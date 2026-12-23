import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "./db";
import { env } from "./env";
import { HttpError, badRequest, forbidden, unauthorized } from "./errors";
import { sendOtpSms } from "./sms";

export const SESSION_COOKIE = "lms_session";
const SESSION_DAYS = 30;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_PER_HOUR = 5;

const secretKey = () => new TextEncoder().encode(env.authSecret);

function hashOtp(phone: string, code: string) {
  return createHmac("sha256", env.authSecret).update(`${phone}:${code}`).digest("hex");
}

/** Generates, stores and sends an OTP. Returns the code only in local development. */
export async function requestOtp(phone: string): Promise<{ devCode?: string }> {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await db.otpCode.findMany({
    where: { phone, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
  });
  if (recent[0] && Date.now() - recent[0].createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    throw new HttpError(429, "Please wait 30 seconds before requesting another code");
  }
  if (recent.length >= OTP_MAX_PER_HOUR) {
    throw new HttpError(429, "Too many codes requested. Try again in an hour.");
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.otpCode.create({
    data: { phone, codeHash: hashOtp(phone, code), expiresAt: new Date(Date.now() + OTP_TTL_MS) },
  });
  await sendOtpSms(phone, code);
  return env.smsProvider === "console" && !env.isProduction ? { devCode: code } : {};
}

/** Checks the OTP, creating the user on first login. */
export async function verifyOtp(phone: string, code: string) {
  const otp = await db.otpCode.findFirst({
    where: { phone, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) throw badRequest("Code expired. Please request a new one.");
  if (otp.attempts >= OTP_MAX_ATTEMPTS) throw badRequest("Too many wrong attempts. Request a new code.");

  const a = Buffer.from(otp.codeHash, "hex");
  const b = Buffer.from(hashOtp(phone, code), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw badRequest("Incorrect code");
  }
  // Mark used atomically so the same code cannot be replayed concurrently.
  const used = await db.otpCode.updateMany({
    where: { id: otp.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (used.count !== 1) throw badRequest("Code already used");

  const isSuperAdmin = !!env.superAdminPhone && phone === env.superAdminPhone;
  return db.user.upsert({
    where: { phone },
    create: { phone, isSuperAdmin },
    update: isSuperAdmin ? { isSuperAdmin: true } : {},
  });
}

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};

async function userIdFromToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    // Scoped tokens (e.g. payment hand-off) are never full sessions.
    if (payload.scope) return null;
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

/**
 * Short-lived token that only allows paying one specific payment. Used when the
 * mobile app opens the web checkout page in the system browser.
 */
export async function createPayToken(userId: string, paymentId: string): Promise<string> {
  return new SignJWT({ scope: "pay", pid: paymentId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secretKey());
}

export async function verifyPayToken(token: string | null | undefined, paymentId: string): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.scope === "pay" && payload.pid === paymentId ? (payload.sub ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Current user for API routes: mobile sends "Authorization: Bearer <token>",
 * the web app sends the session cookie.
 */
export async function getUserFromRequest(req: Request) {
  const header = req.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  const cookieToken = bearer ? undefined : (await cookies()).get(SESSION_COOKIE)?.value;
  const id = await userIdFromToken(bearer ?? cookieToken);
  return id ? db.user.findUnique({ where: { id } }) : null;
}

/** Current user for server components (cookie only). */
export async function getCurrentUser() {
  const id = await userIdFromToken((await cookies()).get(SESSION_COOKIE)?.value);
  return id ? db.user.findUnique({ where: { id } }) : null;
}

export async function requireUser(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) throw unauthorized();
  return user;
}

export async function requireSuperAdmin(req: Request) {
  const user = await requireUser(req);
  if (!user.isSuperAdmin) throw forbidden();
  return user;
}
