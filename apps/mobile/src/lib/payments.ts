import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { api } from "./api";

export interface CheckoutSession {
  paymentId: string;
  amountPaise: number;
}

/**
 * Pays in the system browser using the web checkout page (Razorpay Checkout runs there),
 * then returns to the app through a deep link. Works in Expo Go and in store builds.
 */
export async function payInBrowser(session: CheckoutSession): Promise<"paid" | "cancelled"> {
  const { url } = await api<{ url: string }>("POST", `/payments/${session.paymentId}/handoff`);
  const returnUrl = Linking.createURL("payment");
  const [base, hash] = url.split("#");
  const full = `${base}?return=${encodeURIComponent(returnUrl)}#${hash}`;
  const result = await WebBrowser.openAuthSessionAsync(full, returnUrl);

  // Whatever the browser reported, ask the server: it is the source of truth.
  const state = await api<{ status: string }>("GET", `/payments/${session.paymentId}/checkout`).catch(() => null);
  if (state?.status === "PAID") return "paid";
  if (result.type === "success" && result.url.includes("status=paid")) return "paid";
  return "cancelled";
}
