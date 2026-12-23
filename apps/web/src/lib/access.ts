import type { MemberRole, User } from "@prisma/client";
import { db } from "./db";
import { forbidden, notFound } from "./errors";

export type StaffRole = Extract<MemberRole, "OWNER" | "TEACHER">;

/**
 * Ensures the user belongs to the institute with one of the given roles.
 * Super-admins may view any institute's management screens.
 */
export async function requireMembership(user: User, instituteId: string, roles: MemberRole[]) {
  const membership = await db.membership.findUnique({
    where: { userId_instituteId: { userId: user.id, instituteId } },
    include: { institute: true },
  });
  if (membership && roles.includes(membership.role)) return membership;
  if (user.isSuperAdmin) {
    const institute = await db.institute.findUnique({ where: { id: instituteId } });
    if (!institute) throw notFound("Institute not found");
    return { userId: user.id, instituteId, role: "OWNER" as MemberRole, institute, id: "superadmin", createdAt: new Date() };
  }
  throw forbidden();
}

export const requireStaff = (user: User, instituteId: string) =>
  requireMembership(user, instituteId, ["OWNER", "TEACHER"]);
export const requireOwner = (user: User, instituteId: string) =>
  requireMembership(user, instituteId, ["OWNER"]);
export const requireStudent = (user: User, instituteId: string) =>
  requireMembership(user, instituteId, ["STUDENT", "OWNER", "TEACHER"]);

/** Loads a course and checks the user is staff of its institute. */
export async function requireCourseStaff(user: User, courseId: string) {
  const course = await db.course.findUnique({ where: { id: courseId } });
  if (!course) throw notFound("Course not found");
  await requireStaff(user, course.instituteId);
  return course;
}
