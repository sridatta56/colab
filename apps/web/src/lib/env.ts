function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  get authSecret() {
    const s = required("AUTH_SECRET");
    if (process.env.NODE_ENV === "production" && s.length < 32) {
      throw new Error("AUTH_SECRET must be at least 32 characters in production");
    }
    return s;
  },
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  superAdminPhone: process.env.SUPER_ADMIN_PHONE ?? "",
  smsProvider: process.env.SMS_PROVIDER ?? "console",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
  platformName: process.env.PLATFORM_NAME ?? "EduPlatform",
  platformGstin: process.env.PLATFORM_GSTIN ?? "",
  platformAddress: process.env.PLATFORM_ADDRESS ?? "",
  isProduction: process.env.NODE_ENV === "production",
  /** The built-in test checkout is only ever available outside production. */
  get testPaymentsEnabled() {
    return !this.isProduction && !this.razorpayKeyId;
  },
};
