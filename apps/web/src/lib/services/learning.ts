import { computeCheckout, type CourseDetailDTO, type CourseSummaryDTO, type LiveClassDTO } from "@lms/shared";
import type { User } from "@prisma/client";
import { db } from "../db";
import { forbidden, notFound } from "../errors";
import { getSettings, ratesOf } from "../settings";

async function isStaff(userId: string | undefined, instituteId: string) {
  if (!userId) return false;
  const m = await db.membership.findUnique({ where: { userId_instituteId: { userId, instituteId } } });
  return m?.role === "OWNER" || m?.role === "TEACHER";
}

/** Published courses of an institute, as a student (or visitor) sees them. */
export async function listCourses(user: User | null, instituteId: string, onlyEnrolled = false): Promise<CourseSummaryDTO[]> {
  const institute = await db.institute.findUnique({ where: { id: instituteId } });
  if (!institute) throw notFound("Institute not found");
  const settings = await getSettings();
  const courses = await db.course.findMany({
    where: {
      instituteId,
      published: true,
      ...(onlyEnrolled ? { enrollments: { some: { userId: user?.id ?? "-" } } } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      modules: { select: { lessons: { select: { id: true } } } },
      enrollments: { where: { userId: user?.id ?? "-" }, select: { id: true } },
    },
  });
  const lessonIds = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const done = user
    ? new Set(
        (
          await db.lessonProgress.findMany({
            where: { userId: user.id, completed: true, lessonId: { in: lessonIds } },
            select: { lessonId: true },
          })
        ).map((p) => p.lessonId),
      )
    : new Set<string>();

  return courses.map((c) => {
    const ids = c.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const completed = ids.filter((id) => done.has(id)).length;
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      thumbnailUrl: c.thumbnailUrl,
      pricePaise: c.pricePaise,
      studentPricePaise: computeCheckout(c.pricePaise, institute.commissionMode, ratesOf(settings)).studentPaysPaise,
      enrolled: c.enrollments.length > 0,
      lessonCount: ids.length,
      progressPercent: ids.length ? Math.round((completed / ids.length) * 100) : 0,
    };
  });
}

/** Course with its syllabus. Lesson URLs are only revealed to enrolled students, staff, or for free previews. */
export async function getCourseDetail(user: User | null, courseId: string): Promise<CourseDetailDTO & { instituteId: string }> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    include: {
      institute: true,
      modules: { orderBy: { position: "asc" }, include: { lessons: { orderBy: { position: "asc" } } } },
      enrollments: { where: { userId: user?.id ?? "-" }, select: { id: true } },
    },
  });
  if (!course) throw notFound("Course not found");
  const staff = await isStaff(user?.id, course.instituteId);
  if (!course.published && !staff && !user?.isSuperAdmin) throw notFound("Course not found");

  const enrolled = course.enrollments.length > 0;
  const canView = enrolled || staff || !!user?.isSuperAdmin;
  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const done = user
    ? new Set(
        (
          await db.lessonProgress.findMany({
            where: { userId: user.id, completed: true, lessonId: { in: lessonIds } },
            select: { lessonId: true },
          })
        ).map((p) => p.lessonId),
      )
    : new Set<string>();
  const settings = await getSettings();

  return {
    id: course.id,
    instituteId: course.instituteId,
    title: course.title,
    description: course.description,
    thumbnailUrl: course.thumbnailUrl,
    pricePaise: course.pricePaise,
    studentPricePaise: computeCheckout(course.pricePaise, course.institute.commissionMode, ratesOf(settings)).studentPaysPaise,
    enrolled,
    lessonCount: lessonIds.length,
    progressPercent: lessonIds.length ? Math.round((done.size / lessonIds.length) * 100) : 0,
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => {
        const visible = canView || l.isPreview;
        return {
          id: l.id,
          title: l.title,
          type: l.type,
          durationSec: l.durationSec,
          isPreview: l.isPreview,
          completed: done.has(l.id),
          ...(visible ? { url: l.url, content: l.content } : {}),
        };
      }),
    })),
  };
}

export async function updateLessonProgress(user: User, lessonId: string, data: { completed?: boolean; positionSec?: number }) {
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, include: { module: true } });
  if (!lesson) throw notFound("Lesson not found");
  const enrolled = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: lesson.module.courseId } },
  });
  if (!enrolled && !lesson.isPreview) throw forbidden("Enrol in the course to track progress");
  return db.lessonProgress.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    create: { userId: user.id, lessonId, completed: data.completed ?? false, positionSec: data.positionSec ?? 0 },
    update: data,
  });
}

function liveStatus(startsAt: Date, durationMin: number, now = new Date()): LiveClassDTO["status"] {
  const end = startsAt.getTime() + durationMin * 60_000;
  // Allow joining 10 minutes early.
  if (now.getTime() < startsAt.getTime() - 10 * 60_000) return "UPCOMING";
  if (now.getTime() <= end) return "LIVE";
  return "ENDED";
}

/** Live classes for batches the student belongs to (staff see all), from 1 day ago onwards. */
export async function listLiveClasses(user: User, instituteId: string): Promise<LiveClassDTO[]> {
  const staff = (await isStaff(user.id, instituteId)) || user.isSuperAdmin;
  const classes = await db.liveClass.findMany({
    where: {
      batch: { instituteId, ...(staff ? {} : { members: { some: { userId: user.id } } }) },
      startsAt: { gte: new Date(Date.now() - 24 * 3600_000) },
    },
    include: { batch: true },
    orderBy: { startsAt: "asc" },
    take: 100,
  });
  return classes.map((c) => ({
    id: c.id,
    title: c.title,
    batchName: c.batch.name,
    startsAt: c.startsAt.toISOString(),
    durationMin: c.durationMin,
    status: liveStatus(c.startsAt, c.durationMin),
  }));
}

/** Records attendance and returns the meeting link. */
export async function joinLiveClass(user: User, liveClassId: string): Promise<{ meetingUrl: string }> {
  const c = await db.liveClass.findUnique({ where: { id: liveClassId }, include: { batch: true } });
  if (!c) throw notFound("Class not found");
  const staff = (await isStaff(user.id, c.batch.instituteId)) || user.isSuperAdmin;
  if (!staff) {
    const member = await db.batchMember.findUnique({ where: { batchId_userId: { batchId: c.batchId, userId: user.id } } });
    if (!member) throw forbidden("You are not in this batch");
    const status = liveStatus(c.startsAt, c.durationMin);
    if (status === "UPCOMING") throw forbidden("This class has not started yet. You can join 10 minutes before it starts.");
    if (status === "ENDED") throw forbidden("This class has ended");
    await db.attendance.upsert({
      where: { liveClassId_userId: { liveClassId, userId: user.id } },
      create: { liveClassId, userId: user.id },
      update: {},
    });
  }
  return { meetingUrl: c.meetingUrl };
}
