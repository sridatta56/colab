import { computeCheckout, computeMonthlyFee, type Coupon as FeeCoupon } from "@lms/shared";
import type { Coupon, Payment, Prisma, User } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { createRazorpayOrder } from "../razorpay";
import { addMonth, financialYear, getSettings, isInstituteOpen, ratesOf } from "../settings";

export interface CheckoutSession {
  paymentId: string;
  amountPaise: number;
  gateway: "razorpay" | "test";
  /** Razorpay order id and public key, for the Checkout widget. */
  orderId: string;
  keyId: string | null;
  description: string;
}

/** Finds a usable coupon for a course's institute, or throws a friendly error. */
export async function findCoupon(instituteId: string, code: string | undefined | null): Promise<Coupon | null> {
  if (!code) return null;
  const coupon = await db.coupon.findUnique({
    where: { instituteId_code: { instituteId, code: code.trim().toUpperCase() } },
  });
  if (!coupon || !coupon.active) throw badRequest("Invalid coupon code");
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw badRequest("This coupon has expired");
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) throw badRequest("This coupon has been fully used");
  return coupon;
}

const feeCoupon = (c: Coupon | null): FeeCoupon | null => (c ? { type: c.type, value: c.value } : null);

/** Price preview shown before paying. */
export async function quoteCourse(courseId: string, couponCode?: string | null) {
  const course = await db.course.findUnique({ where: { id: courseId }, include: { institute: true } });
  if (!course || !course.published) throw notFound("Course not found");
  const [settings, coupon] = await Promise.all([getSettings(), findCoupon(course.instituteId, couponCode)]);
  return computeCheckout(course.pricePaise, course.institute.commissionMode, ratesOf(settings), feeCoupon(coupon));
}

/**
 * Starts a course purchase. Free courses (or 100% coupons) enrol immediately.
 * Paid courses create a Razorpay order that routes the institute's share to its linked account.
 */
export async function startCoursePurchase(
  user: User,
  courseId: string,
  couponCode?: string | null,
): Promise<{ enrolled: true } | CheckoutSession> {
  const course = await db.course.findUnique({ where: { id: courseId }, include: { institute: true } });
  if (!course || !course.published) throw notFound("Course not found");
  const settings = await getSettings();
  if (!isInstituteOpen(course.institute, settings)) {
    throw forbidden("This institute is not accepting enrolments right now");
  }

  const existing = await db.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } } });
  if (existing) throw conflict("You are already enrolled in this course");

  // Buying a course makes you a student of the institute.
  await db.membership.upsert({
    where: { userId_instituteId: { userId: user.id, instituteId: course.instituteId } },
    create: { userId: user.id, instituteId: course.instituteId, role: "STUDENT" },
    update: {},
  });

  const coupon = await findCoupon(course.instituteId, couponCode);
  const fees = computeCheckout(course.pricePaise, course.institute.commissionMode, ratesOf(settings), feeCoupon(coupon));

  if (fees.studentPaysPaise === 0) {
    await db.$transaction(async (tx) => {
      await tx.enrollment.create({ data: { userId: user.id, courseId, source: "FREE" } });
      if (coupon) await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
    });
    return { enrolled: true };
  }

  const useTestGateway = env.testPaymentsEnabled;
  if (!useTestGateway && !course.institute.razorpayAccountId) {
    throw badRequest("This institute has not finished setting up payouts yet");
  }

  const payment = await db.payment.create({
    data: {
      kind: "COURSE_PURCHASE",
      instituteId: course.instituteId,
      userId: user.id,
      courseId,
      couponId: coupon?.id,
      listPricePaise: fees.listPricePaise,
      discountPaise: fees.discountPaise,
      netPricePaise: fees.netPricePaise,
      commissionPaise: fees.commissionPaise,
      commissionGstPaise: fees.commissionGstPaise,
      amountPaise: fees.studentPaysPaise,
      institutePayoutPaise: fees.institutePayoutPaise,
      platformRevenuePaise: fees.platformRevenuePaise,
      commissionMode: fees.commissionMode,
      commissionBps: settings.commissionBps,
      gstBps: settings.gstBps,
      gateway: useTestGateway ? "test" : "razorpay",
    },
  });

  const orderId = useTestGateway
    ? `test_order_${payment.id}`
    : (
        await createRazorpayOrder({
          amountPaise: fees.studentPaysPaise,
          receipt: payment.id,
          notes: { paymentId: payment.id, courseId },
          transfers:
            fees.institutePayoutPaise > 0
              ? [
                  {
                    account: course.institute.razorpayAccountId!,
                    amount: fees.institutePayoutPaise,
                    currency: "INR",
                    notes: { paymentId: payment.id },
                  },
                ]
              : undefined,
        })
      ).id;

  await db.payment.update({ where: { id: payment.id }, data: { gatewayOrderId: orderId } });
  return {
    paymentId: payment.id,
    amountPaise: fees.studentPaysPaise,
    gateway: useTestGateway ? "test" : "razorpay",
    orderId,
    keyId: useTestGateway ? null : env.razorpayKeyId,
    description: course.title,
  };
}

/** Starts the institute's monthly platform fee payment (paid to the platform, no split). */
export async function startSubscriptionPayment(user: User, instituteId: string): Promise<CheckoutSession> {
  const institute = await db.institute.findUnique({ where: { id: instituteId } });
  if (!institute) throw notFound("Institute not found");
  const settings = await getSettings();
  const fee = computeMonthlyFee(ratesOf(settings));
  const periodStart = institute.subscriptionPaidUntil > new Date() ? institute.subscriptionPaidUntil : new Date();
  const useTestGateway = env.testPaymentsEnabled;

  const payment = await db.payment.create({
    data: {
      kind: "PLATFORM_SUBSCRIPTION",
      instituteId,
      userId: user.id,
      listPricePaise: fee.feePaise,
      netPricePaise: fee.feePaise,
      commissionPaise: fee.feePaise,
      commissionGstPaise: fee.gstPaise,
      amountPaise: fee.totalPaise,
      platformRevenuePaise: fee.totalPaise,
      commissionBps: 0,
      gstBps: settings.gstBps,
      periodStart,
      periodEnd: addMonth(periodStart),
      gateway: useTestGateway ? "test" : "razorpay",
    },
  });
  const orderId = useTestGateway
    ? `test_order_${payment.id}`
    : (await createRazorpayOrder({ amountPaise: fee.totalPaise, receipt: payment.id, notes: { paymentId: payment.id, instituteId } })).id;
  await db.payment.update({ where: { id: payment.id }, data: { gatewayOrderId: orderId } });

  return {
    paymentId: payment.id,
    amountPaise: fee.totalPaise,
    gateway: useTestGateway ? "test" : "razorpay",
    orderId,
    keyId: useTestGateway ? null : env.razorpayKeyId,
    description: "Monthly platform fee",
  };
}

async function nextInvoiceNumber(tx: Prisma.TransactionClient, at: Date) {
  const fy = financialYear(at);
  const counter = await tx.counter.upsert({
    where: { key: `invoice:${fy}` },
    create: { key: `invoice:${fy}`, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `INV/${fy}/${String(counter.value).padStart(6, "0")}`;
}

/**
 * Marks a payment as paid and grants what was bought. Idempotent: safe to call
 * from both the checkout callback and the Razorpay webhook.
 */
export async function completePayment(paymentId: string, gatewayPaymentId: string): Promise<Payment> {
  return db.$transaction(async (tx) => {
    const now = new Date();
    const claimed = await tx.payment.updateMany({
      // FAILED is included: Razorpay lets the payer retry on the same order after a failed attempt.
      where: { id: paymentId, status: { in: ["CREATED", "FAILED"] } },
      data: { status: "PAID", gatewayPaymentId, paidAt: now },
    });
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (claimed.count === 0) return payment; // already processed

    const invoiceNumber = await nextInvoiceNumber(tx, now);
    await tx.payment.update({ where: { id: paymentId }, data: { invoiceNumber } });

    if (payment.kind === "COURSE_PURCHASE" && payment.courseId) {
      await tx.enrollment.upsert({
        where: { userId_courseId: { userId: payment.userId, courseId: payment.courseId } },
        create: { userId: payment.userId, courseId: payment.courseId, source: "PURCHASE" },
        update: {},
      });
      if (payment.couponId) {
        await tx.coupon.update({ where: { id: payment.couponId }, data: { usedCount: { increment: 1 } } });
      }
    } else if (payment.kind === "PLATFORM_SUBSCRIPTION") {
      const institute = await tx.institute.findUniqueOrThrow({ where: { id: payment.instituteId } });
      const from = institute.subscriptionPaidUntil > now ? institute.subscriptionPaidUntil : now;
      const to = addMonth(from);
      await tx.institute.update({ where: { id: payment.instituteId }, data: { subscriptionPaidUntil: to } });
      // Record the period actually covered (it may differ from the one quoted if paid late).
      await tx.payment.update({ where: { id: paymentId }, data: { periodStart: from, periodEnd: to } });
      return { ...payment, invoiceNumber, periodStart: from, periodEnd: to };
    }
    return { ...payment, invoiceNumber };
  });
}
