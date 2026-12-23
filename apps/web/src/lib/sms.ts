import { env } from "./env";

/** Sends the OTP by SMS. Add providers here (MSG91 is common in India). */
export async function sendOtpSms(phone: string, code: string): Promise<void> {
  switch (env.smsProvider) {
    case "console":
      if (env.isProduction) throw new Error("SMS_PROVIDER=console is not allowed in production");
      console.log(`[dev sms] OTP for ${phone}: ${code}`);
      return;
    case "msg91": {
      const res = await fetch("https://control.msg91.com/api/v5/otp?" + new URLSearchParams({
        template_id: process.env.MSG91_TEMPLATE_ID ?? "",
        mobile: `91${phone}`,
        otp: code,
      }), {
        method: "POST",
        headers: { authkey: process.env.MSG91_AUTH_KEY ?? "", "content-type": "application/json" },
      });
      if (!res.ok) throw new Error(`MSG91 responded ${res.status}`);
      return;
    }
    default:
      throw new Error(`Unknown SMS_PROVIDER ${env.smsProvider}`);
  }
}
