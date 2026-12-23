import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { completePayment } from "@/lib/services/payments";

export const dynamic = "force-dynamic";

/**
 * Razorpay webhook (configure "payment.captured" and "order.paid" in the Razorpay dashboard).
 * This is the source of truth if the student closes the app before checkout reports back.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  const event = JSON.parse(raw) as {
    event: string;
    payload: { payment?: { entity: { id: string; order_id: string; status: string } } };
  };
  const p = event.payload.payment?.entity;
  if ((event.event === "payment.captured" || event.event === "order.paid") && p?.order_id) {
    const payment = await db.payment.findUnique({ where: { gatewayOrderId: p.order_id } });
    if (payment) await completePayment(payment.id, p.id);
  } else if (event.event === "payment.failed" && p?.order_id) {
    await db.payment.updateMany({ where: { gatewayOrderId: p.order_id, status: "CREATED" }, data: { status: "FAILED" } });
  }
  return NextResponse.json({ ok: true });
}
