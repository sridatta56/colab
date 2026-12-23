import { NextResponse } from "next/server";
import { z } from "zod";
import { computeMonthlyFee } from "@lms/shared";
import { db } from "../db";
import { env } from "../env";
import { badRequest, forbidden, notFound, unauthorized } from "../errors";
import { parseBody } from "../http";
import { normalizePhone } from "../phone";
import {
  SESSION_COOKIE,
  createPayToken,
  createSessionToken,
  getUserFromRequest,
  requestOtp,
  requireSuperAdmin,
  requireUser,
  sessionCookieOptions,
  verifyOtp,
  verifyPayToken,
} from "../auth";
import { requireCourseStaff, requireOwner, requireStaff, requireStudent } from "../access";
import { verifyCheckoutSignature } from "../razorpay";
import { getSettings, isInstituteOpen, ratesOf } from "../settings";
import { addMemberByPhone, createInstitute, getMe, jitsiUrl, joinByCode } from "../services/institutes";
import { getCourseDetail, joinLiveClass, listCourses, listLiveClasses, updateLessonProgress } from "../services/learning";
import { completePayment, quoteCourse, startCoursePurchase, startSubscriptionPayment } from "../services/payments";
import { getResult, leaderboard, listTests, saveAnswers, startAttempt, submitAttempt } from "../services/tests";
import { compile, type RouteDef } from "./router";

// ─── Shared validators ──────────────────────────────────────────────────────

const phoneSchema = z.string().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) {
    ctx.addIssue({ code: "custom", message: "Enter a valid 10-digit mobile number" });
    return z.NEVER;
  }
  return p;
});
const paise = z.number().int().min(0).max(100_000_000); // up to ₹10 lakh
const httpUrl = z.string().trim().url().refine((u) => /^https?:\/\//i.test(u), "Must be an http(s) link");
const optionalUrl = z.union([httpUrl, z.literal("").transform(() => null), z.null()]).optional();
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

// ─── Auth & profile ─────────────────────────────────────────────────────────

const auth: RouteDef[] = [
  [
    "POST",
    "/auth/otp",
    async (req) => {
      const { phone } = await parseBody(req, z.object({ phone: phoneSchema }));
      return { sent: true, ...(await requestOtp(phone)) };
    },
  ],
  [
    "POST",
    "/auth/verify",
    async (req) => {
      const { phone, code } = await parseBody(req, z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/) }));
      const user = await verifyOtp(phone, code);
      const token = await createSessionToken(user.id);
      const res = NextResponse.json({ token, needsProfile: !user.name, ...(await getMe(user)) });
      res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
      return res;
    },
  ],
  [
    "POST",
    "/auth/logout",
    async () => {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
      return res;
    },
  ],
  ["GET", "/me", async (req) => getMe(await requireUser(req))],
  [
    "PATCH",
    "/me",
    async (req) => {
      const user = await requireUser(req);
      const data = await parseBody(
        req,
        z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().email().optional().or(z.literal("")) }),
      );
      const updated = await db.user.update({ where: { id: user.id }, data: { name: data.name, email: data.email || null } });
      return getMe(updated);
    },
  ],
];

// ─── Institutes ─────────────────────────────────────────────────────────────

const instituteUpdate = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  tagline: z.string().trim().max(200).nullable().optional(),
  logoUrl: optionalUrl,
  brandColor: hexColor.optional(),
  commissionMode: z.enum(["DEDUCT_FROM_INSTITUTE", "ADD_TO_STUDENT"]).optional(),
  razorpayAccountId: z
    .union([z.string().trim().regex(/^acc_[A-Za-z0-9]+$/, "Razorpay linked account ids look like acc_XXXX"), z.literal("")])
    .optional(),
  gstin: z
    .union([z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, "GSTIN is 15 characters"), z.literal("")])
    .optional(),
});

const institutes: RouteDef[] = [
  [
    "POST",
    "/institutes",
    async (req) => {
      const user = await requireUser(req);
      const { name } = await parseBody(req, z.object({ name: z.string().trim().min(2).max(100) }));
      return createInstitute(user, name);
    },
  ],
  [
    "POST",
    "/institutes/join",
    async (req) => {
      const user = await requireUser(req);
      const { code } = await parseBody(req, z.object({ code: z.string().trim().min(4).max(12) }));
      const i = await joinByCode(user, code);
      return { instituteId: i.id, name: i.name, slug: i.slug };
    },
  ],
  [
    "GET",
    "/institutes/:id",
    async (_req, { id }) => {
      const i = await db.institute.findFirst({ where: { OR: [{ id }, { slug: id }] } });
      if (!i) throw notFound("Institute not found");
      const open = isInstituteOpen(i, await getSettings());
      return { id: i.id, name: i.name, slug: i.slug, tagline: i.tagline, logoUrl: i.logoUrl, brandColor: i.brandColor, open };
    },
  ],
  [
    "PATCH",
    "/institutes/:id",
    async (req, { id }) => {
      const user = await requireUser(req);
      await requireOwner(user, id);
      const d = await parseBody(req, instituteUpdate);
      // Payout account decides where money goes: only the platform may set it.
      if (d.razorpayAccountId !== undefined && !user.isSuperAdmin) {
        throw forbidden("Only the platform team can change the payout account");
      }
      return db.institute.update({
        where: { id },
        data: {
          ...d,
          razorpayAccountId: d.razorpayAccountId === "" ? null : d.razorpayAccountId,
          gstin: d.gstin === "" ? null : d.gstin,
        },
      });
    },
  ],
  [
    "POST",
    "/institutes/:id/members",
    async (req, { id }) => {
      const user = await requireUser(req);
      const body = await parseBody(
        req,
        z.object({ phone: z.string(), role: z.enum(["TEACHER", "STUDENT"]), name: z.string().trim().max(80).optional() }),
      );
      // Only owners can add teachers; any staff member can add students.
      if (body.role === "TEACHER") await requireOwner(user, id);
      else await requireStaff(user, id);
      return addMemberByPhone(id, body.phone, body.role, body.name);
    },
  ],
  [
    "DELETE",
    "/institutes/:id/members/:userId",
    async (req, { id, userId }) => {
      const user = await requireUser(req);
      const m = await db.membership.findUnique({ where: { userId_instituteId: { userId, instituteId: id } } });
      if (!m) throw notFound("Member not found");
      if (m.role === "OWNER") throw forbidden("The owner cannot be removed");
      if (m.role === "TEACHER") await requireOwner(user, id);
      else await requireStaff(user, id);
      await db.membership.delete({ where: { id: m.id } });
      return { ok: true };
    },
  ],
];

// ─── Student: courses, lessons, live classes, tests ─────────────────────────

const student: RouteDef[] = [
  [
    "GET",
    "/institutes/:id/courses",
    async (req, { id }) => {
      const user = await requireUser(req);
      await requireStudent(user, id);
      const mine = new URL(req.url).searchParams.get("mine") === "1";
      return listCourses(user, id, mine);
    },
  ],
  [
    "GET",
    "/courses/:id",
    async (req, { id }) => getCourseDetail(await requireUser(req), id),
  ],
  [
    "POST",
    "/courses/:id/quote",
    async (req, { id }) => {
      await requireUser(req);
      const { coupon } = await parseBody(req, z.object({ coupon: z.string().max(40).optional() }));
      return quoteCourse(id, coupon);
    },
  ],
  [
    "POST",
    "/courses/:id/checkout",
    async (req, { id }) => {
      const user = await requireUser(req);
      const { coupon } = await parseBody(req, z.object({ coupon: z.string().max(40).optional() }));
      return startCoursePurchase(user, id, coupon);
    },
  ],
  [
    "POST",
    "/lessons/:id/progress",
    async (req, { id }) => {
      const user = await requireUser(req);
      const d = await parseBody(req, z.object({ completed: z.boolean().optional(), positionSec: z.number().int().min(0).optional() }));
      await updateLessonProgress(user, id, d);
      return { ok: true };
    },
  ],
  [
    "GET",
    "/institutes/:id/live-classes",
    async (req, { id }) => {
      const user = await requireUser(req);
      await requireStudent(user, id);
      return listLiveClasses(user, id);
    },
  ],
  ["POST", "/live-classes/:id/join", async (req, { id }) => joinLiveClass(await requireUser(req), id)],
  [
    "GET",
    "/institutes/:id/tests",
    async (req, { id }) => {
      const user = await requireUser(req);
      await requireStudent(user, id);
      return listTests(user, id);
    },
  ],
  ["POST", "/tests/:id/start", async (req, { id }) => startAttempt(await requireUser(req), id)],
  [
    "PUT",
    "/attempts/:id",
    async (req, { id }) => {
      const { answers } = await parseBody(req, z.object({ answers: z.record(z.string(), z.number().int()) }));
      return saveAnswers(await requireUser(req), id, answers);
    },
  ],
  [
    "POST",
    "/attempts/:id/submit",
    async (req, { id }) => {
      const { answers } = await parseBody(req, z.object({ answers: z.record(z.string(), z.number().int()).optional() }));
      return submitAttempt(await requireUser(req), id, answers);
    },
  ],
  ["GET", "/attempts/:id/result", async (req, { id }) => getResult(await requireUser(req), id)],
  [
    "GET",
    "/tests/:id/leaderboard",
    async (req, { id }) => {
      const user = await requireUser(req);
      const test = await db.test.findUnique({ where: { id } });
      if (!test) throw notFound("Test not found");
      await requireStudent(user, test.instituteId);
      return leaderboard(id);
    },
  ],
];

// ─── Payments ───────────────────────────────────────────────────────────────

const payments: RouteDef[] = [
  [
    "POST",
    "/payments/:id/verify",
    async (req, { id }) => {
      // Either a normal session, or the scoped token from the mobile hand-off page.
      const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const userId = (await getUserFromRequest(req))?.id ?? (await verifyPayToken(bearer, id));
      if (!userId) throw unauthorized();
      const payment = await db.payment.findUnique({ where: { id } });
      if (!payment || payment.userId !== userId) throw notFound("Payment not found");
      if (payment.status === "PAID") return { status: "PAID", paymentId: id };

      if (payment.gateway === "test") {
        if (!env.testPaymentsEnabled) throw forbidden("Test payments are disabled");
        const done = await completePayment(id, `test_pay_${id}`);
        return { status: done.status, paymentId: id };
      }
      const body = await parseBody(
        req,
        z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }),
      );
      if (body.razorpay_order_id !== payment.gatewayOrderId) throw badRequest("Order mismatch");
      if (!verifyCheckoutSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
        throw badRequest("Payment could not be verified");
      }
      const done = await completePayment(id, body.razorpay_payment_id);
      return { status: done.status, paymentId: id };
    },
  ],
  [
    "GET",
    "/payments/:id/checkout",
    async (req, { id }) => {
      const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const userId = (await getUserFromRequest(req))?.id ?? (await verifyPayToken(bearer, id));
      if (!userId) throw unauthorized();
      const p = await db.payment.findUnique({ where: { id }, include: { course: true, institute: true } });
      if (!p || p.userId !== userId) throw notFound("Payment not found");
      return {
        paymentId: p.id,
        status: p.status,
        amountPaise: p.amountPaise,
        gateway: p.gateway,
        orderId: p.gatewayOrderId,
        keyId: p.gateway === "razorpay" ? env.razorpayKeyId : null,
        description: p.course?.title ?? "Monthly platform fee",
        instituteName: p.institute.name,
        brandColor: p.institute.brandColor,
      };
    },
  ],
  [
    "POST",
    "/payments/:id/handoff",
    async (req, { id }) => {
      const user = await requireUser(req);
      const payment = await db.payment.findUnique({ where: { id } });
      if (!payment || payment.userId !== user.id) throw notFound("Payment not found");
      if (payment.status === "PAID") throw badRequest("Already paid");
      const token = await createPayToken(user.id, id);
      return { url: `${env.appUrl}/pay/${id}#t=${token}` };
    },
  ],
  [
    "GET",
    "/payments",
    async (req) => {
      const user = await requireUser(req);
      return db.payment.findMany({
        where: { userId: user.id, status: "PAID" },
        orderBy: { paidAt: "desc" },
        include: { course: { select: { title: true } }, institute: { select: { name: true } } },
      });
    },
  ],
];

// ─── Institute management (web dashboard) ───────────────────────────────────

const courseInput = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
  thumbnailUrl: optionalUrl,
  pricePaise: paise.optional(),
  published: z.boolean().optional(),
});
const lessonInput = z.object({
  title: z.string().trim().min(1).max(150),
  type: z.enum(["VIDEO", "PDF", "TEXT"]),
  url: optionalUrl,
  content: z.string().max(50_000).nullable().optional(),
  durationSec: z.number().int().min(0).nullable().optional(),
  isPreview: z.boolean().optional(),
});
const questionInput = z
  .object({
    text: z.string().trim().min(1).max(5000),
    options: z.array(z.string().trim().min(1).max(1000)).min(2).max(6),
    correctIndex: z.number().int().min(0),
    explanation: z.string().trim().max(5000).nullable().optional(),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: "Correct option is out of range", path: ["correctIndex"] });

async function staffForModule(req: Request, moduleId: string) {
  const user = await requireUser(req);
  const m = await db.module.findUnique({ where: { id: moduleId } });
  if (!m) throw notFound("Module not found");
  await requireCourseStaff(user, m.courseId);
  return m;
}
async function staffForLesson(req: Request, lessonId: string) {
  const l = await db.lesson.findUnique({ where: { id: lessonId } });
  if (!l) throw notFound("Lesson not found");
  await staffForModule(req, l.moduleId);
  return l;
}
async function staffForBatch(req: Request, batchId: string) {
  const user = await requireUser(req);
  const b = await db.batch.findUnique({ where: { id: batchId } });
  if (!b) throw notFound("Batch not found");
  await requireStaff(user, b.instituteId);
  return b;
}
async function staffForTest(req: Request, testId: string) {
  const user = await requireUser(req);
  const t = await db.test.findUnique({ where: { id: testId } });
  if (!t) throw notFound("Test not found");
  await requireStaff(user, t.instituteId);
  return t;
}
/** Makes sure a course/batch id given in a body belongs to the same institute. */
async function assertSameInstitute(instituteId: string, courseId?: string | null, batchId?: string | null) {
  if (courseId && !(await db.course.count({ where: { id: courseId, instituteId } }))) throw badRequest("Unknown course");
  if (batchId && !(await db.batch.count({ where: { id: batchId, instituteId } }))) throw badRequest("Unknown batch");
}

const manage: RouteDef[] = [
  // Courses
  [
    "POST",
    "/institutes/:id/courses",
    async (req, { id }) => {
      await requireStaff(await requireUser(req), id);
      const d = await parseBody(req, courseInput);
      return db.course.create({ data: { ...d, instituteId: id } });
    },
  ],
  [
    "PATCH",
    "/courses/:id",
    async (req, { id }) => {
      await requireCourseStaff(await requireUser(req), id);
      return db.course.update({ where: { id }, data: await parseBody(req, courseInput.partial()) });
    },
  ],
  [
    "DELETE",
    "/courses/:id",
    async (req, { id }) => {
      await requireCourseStaff(await requireUser(req), id);
      if (await db.payment.count({ where: { courseId: id, status: "PAID" } })) {
        throw badRequest("This course has paid enrolments. Unpublish it instead of deleting.");
      }
      await db.course.delete({ where: { id } });
      return { ok: true };
    },
  ],
  [
    "POST",
    "/courses/:id/enroll",
    async (req, { id }) => {
      const course = await requireCourseStaff(await requireUser(req), id);
      const { phone } = await parseBody(req, z.object({ phone: z.string() }));
      const m = await addMemberByPhone(course.instituteId, phone, "STUDENT");
      return db.enrollment.upsert({
        where: { userId_courseId: { userId: m.userId, courseId: id } },
        create: { userId: m.userId, courseId: id, source: "MANUAL" },
        update: {},
      });
    },
  ],
  // Modules
  [
    "POST",
    "/courses/:id/modules",
    async (req, { id }) => {
      await requireCourseStaff(await requireUser(req), id);
      const { title } = await parseBody(req, z.object({ title: z.string().trim().min(1).max(150) }));
      const position = await db.module.count({ where: { courseId: id } });
      return db.module.create({ data: { courseId: id, title, position } });
    },
  ],
  [
    "PATCH",
    "/modules/:id",
    async (req, { id }) => {
      await staffForModule(req, id);
      const d = await parseBody(req, z.object({ title: z.string().trim().min(1).max(150).optional(), position: z.number().int().min(0).optional() }));
      return db.module.update({ where: { id }, data: d });
    },
  ],
  [
    "DELETE",
    "/modules/:id",
    async (req, { id }) => {
      await staffForModule(req, id);
      await db.module.delete({ where: { id } });
      return { ok: true };
    },
  ],
  // Lessons
  [
    "POST",
    "/modules/:id/lessons",
    async (req, { id }) => {
      await staffForModule(req, id);
      const d = await parseBody(req, lessonInput);
      const position = await db.lesson.count({ where: { moduleId: id } });
      return db.lesson.create({ data: { ...d, moduleId: id, position } });
    },
  ],
  [
    "PATCH",
    "/lessons/:id",
    async (req, { id }) => {
      await staffForLesson(req, id);
      const d = await parseBody(req, lessonInput.partial().extend({ position: z.number().int().min(0).optional() }));
      return db.lesson.update({ where: { id }, data: d });
    },
  ],
  [
    "DELETE",
    "/lessons/:id",
    async (req, { id }) => {
      await staffForLesson(req, id);
      await db.lesson.delete({ where: { id } });
      return { ok: true };
    },
  ],
  // Batches & live classes
  [
    "POST",
    "/institutes/:id/batches",
    async (req, { id }) => {
      await requireStaff(await requireUser(req), id);
      const d = await parseBody(req, z.object({ name: z.string().trim().min(1).max(100), courseId: z.string().nullable().optional() }));
      await assertSameInstitute(id, d.courseId);
      const batch = await db.batch.create({ data: { ...d, instituteId: id } });
      // Everyone already enrolled in the linked course joins the batch.
      if (d.courseId) {
        const enrolled = await db.enrollment.findMany({ where: { courseId: d.courseId }, select: { userId: true } });
        if (enrolled.length) {
          await db.batchMember.createMany({ data: enrolled.map((e) => ({ batchId: batch.id, userId: e.userId })), skipDuplicates: true });
        }
      }
      return batch;
    },
  ],
  [
    "DELETE",
    "/batches/:id",
    async (req, { id }) => {
      await staffForBatch(req, id);
      await db.batch.delete({ where: { id } });
      return { ok: true };
    },
  ],
  [
    "POST",
    "/batches/:id/members",
    async (req, { id }) => {
      const batch = await staffForBatch(req, id);
      const { phone } = await parseBody(req, z.object({ phone: z.string() }));
      const m = await addMemberByPhone(batch.instituteId, phone, "STUDENT");
      return db.batchMember.upsert({
        where: { batchId_userId: { batchId: id, userId: m.userId } },
        create: { batchId: id, userId: m.userId },
        update: {},
      });
    },
  ],
  [
    "DELETE",
    "/batches/:id/members/:userId",
    async (req, { id, userId }) => {
      await staffForBatch(req, id);
      await db.batchMember.deleteMany({ where: { batchId: id, userId } });
      return { ok: true };
    },
  ],
  [
    "POST",
    "/batches/:id/live-classes",
    async (req, { id }) => {
      const batch = await staffForBatch(req, id);
      const d = await parseBody(
        req,
        z.object({
          title: z.string().trim().min(1).max(150),
          startsAt: z.coerce.date(),
          durationMin: z.number().int().min(5).max(600),
          meetingUrl: optionalUrl,
        }),
      );
      const institute = await db.institute.findUniqueOrThrow({ where: { id: batch.instituteId } });
      return db.liveClass.create({
        data: { batchId: id, title: d.title, startsAt: d.startsAt, durationMin: d.durationMin, meetingUrl: d.meetingUrl || jitsiUrl(institute.slug) },
      });
    },
  ],
  [
    "DELETE",
    "/live-classes/:id",
    async (req, { id }) => {
      const c = await db.liveClass.findUnique({ where: { id } });
      if (!c) throw notFound("Class not found");
      await staffForBatch(req, c.batchId);
      await db.liveClass.delete({ where: { id } });
      return { ok: true };
    },
  ],
  // Tests
  [
    "POST",
    "/institutes/:id/tests",
    async (req, { id }) => {
      await requireStaff(await requireUser(req), id);
      const d = await parseBody(
        req,
        z.object({
          title: z.string().trim().min(1).max(150),
          durationMin: z.number().int().min(1).max(600),
          marksPerQuestion: z.number().int().min(1).max(100).optional(),
          negativeMarks: z.number().int().min(0).max(100).optional(),
          courseId: z.string().nullable().optional(),
          batchId: z.string().nullable().optional(),
        }),
      );
      await assertSameInstitute(id, d.courseId, d.batchId);
      return db.test.create({ data: { ...d, instituteId: id } });
    },
  ],
  [
    "PATCH",
    "/tests/:id",
    async (req, { id }) => {
      const test = await staffForTest(req, id);
      const d = await parseBody(
        req,
        z.object({
          title: z.string().trim().min(1).max(150).optional(),
          durationMin: z.number().int().min(1).max(600).optional(),
          published: z.boolean().optional(),
        }),
      );
      if (d.published && !(await db.question.count({ where: { testId: id } }))) {
        throw badRequest("Add at least one question before publishing");
      }
      if (d.durationMin && (await db.testAttempt.count({ where: { testId: test.id } }))) {
        throw badRequest("Students have already started this test, so its duration can't change");
      }
      return db.test.update({ where: { id }, data: d });
    },
  ],
  [
    "DELETE",
    "/tests/:id",
    async (req, { id }) => {
      await staffForTest(req, id);
      await db.test.delete({ where: { id } });
      return { ok: true };
    },
  ],
  [
    "POST",
    "/tests/:id/questions",
    async (req, { id }) => {
      await staffForTest(req, id);
      const d = await parseBody(req, questionInput);
      const position = await db.question.count({ where: { testId: id } });
      return db.question.create({ data: { ...d, testId: id, position } });
    },
  ],
  [
    "DELETE",
    "/questions/:id",
    async (req, { id }) => {
      const q = await db.question.findUnique({ where: { id } });
      if (!q) throw notFound("Question not found");
      await staffForTest(req, q.testId);
      if (await db.testAttempt.count({ where: { testId: q.testId } })) {
        throw badRequest("Students have already attempted this test, so questions can't be removed");
      }
      await db.question.delete({ where: { id } });
      return { ok: true };
    },
  ],
  // Coupons
  [
    "POST",
    "/institutes/:id/coupons",
    async (req, { id }) => {
      await requireStaff(await requireUser(req), id);
      const d = await parseBody(
        req,
        z
          .object({
            code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,20}$/, "3–20 letters or numbers"),
            type: z.enum(["PERCENT", "FLAT"]),
            value: z.number().int().min(1),
            maxUses: z.number().int().min(1).nullable().optional(),
            expiresAt: z.coerce.date().nullable().optional(),
          })
          .refine((c) => c.type !== "PERCENT" || c.value <= 10_000, { message: "Percent cannot exceed 100%", path: ["value"] }),
      );
      return db.coupon.create({ data: { ...d, instituteId: id } });
    },
  ],
  [
    "PATCH",
    "/coupons/:id",
    async (req, { id }) => {
      const c = await db.coupon.findUnique({ where: { id } });
      if (!c) throw notFound("Coupon not found");
      await requireStaff(await requireUser(req), c.instituteId);
      const { active } = await parseBody(req, z.object({ active: z.boolean() }));
      return db.coupon.update({ where: { id }, data: { active } });
    },
  ],
  // Platform subscription
  [
    "POST",
    "/institutes/:id/subscription/checkout",
    async (req, { id }) => {
      const user = await requireUser(req);
      await requireOwner(user, id);
      return startSubscriptionPayment(user, id);
    },
  ],
];

// ─── Super-admin ────────────────────────────────────────────────────────────

const admin: RouteDef[] = [
  [
    "PATCH",
    "/admin/settings",
    async (req) => {
      await requireSuperAdmin(req);
      const d = await parseBody(
        req,
        z.object({
          commissionBps: z.number().int().min(0).max(5000).optional(),
          gstBps: z.number().int().min(0).max(5000).optional(),
          monthlyFeePaise: paise.optional(),
          graceDays: z.number().int().min(0).max(90).optional(),
        }),
      );
      await getSettings();
      const s = await db.platformSettings.update({ where: { id: "default" }, data: d });
      return { ...s, monthly: computeMonthlyFee(ratesOf(s)) };
    },
  ],
  [
    "PATCH",
    "/admin/institutes/:id",
    async (req, { id }) => {
      await requireSuperAdmin(req);
      const d = await parseBody(
        req,
        z.object({ status: z.enum(["ACTIVE", "SUSPENDED"]).optional(), subscriptionPaidUntil: z.coerce.date().optional() }),
      );
      return db.institute.update({ where: { id }, data: d });
    },
  ],
];

export const apiRoutes = compile([...auth, ...institutes, ...student, ...payments, ...manage, ...admin]);
