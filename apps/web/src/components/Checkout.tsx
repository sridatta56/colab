"use client";

import { useState } from "react";
import { formatINR } from "@lms/shared";
import { api } from "./api";

export interface CheckoutSession {
  paymentId: string;
  amountPaise: number;
  gateway: "razorpay" | "test";
  orderId: string;
  keyId: string | null;
  description: string;
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(ev: string, cb: (r: unknown) => void): void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Razorpay. Check your connection."));
    document.body.appendChild(s);
  });
}

/**
 * Opens the payment for a checkout session and verifies it on the server.
 * `authToken` is only used by the mobile hand-off page.
 */
export async function payForSession(
  session: CheckoutSession,
  opts: { name: string; color?: string; prefill?: { contact?: string; name?: string }; verify?: (body: unknown) => Promise<unknown> },
): Promise<"paid" | "cancelled"> {
  const verify = opts.verify ?? ((body: unknown) => api("POST", `/payments/${session.paymentId}/verify`, body));
  if (session.gateway === "test") {
    const ok = window.confirm(
      `TEST PAYMENT (development only)\n\n${session.description}\nAmount: ${formatINR(session.amountPaise)}\n\nPress OK to simulate a successful payment.`,
    );
    if (!ok) return "cancelled";
    await verify({});
    return "paid";
  }
  await loadRazorpay();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: session.keyId,
      order_id: session.orderId,
      amount: session.amountPaise,
      currency: "INR",
      name: opts.name,
      description: session.description,
      prefill: opts.prefill,
      theme: { color: opts.color ?? "#4f46e5" },
      handler: async (r: unknown) => {
        try {
          await verify(r);
          resolve("paid");
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => resolve("cancelled") },
    });
    rzp.open();
  });
}

/** Button that starts a checkout via `startPath`, pays, then calls onPaid. */
export function PayButton({
  startPath,
  body,
  label,
  name,
  color,
  onPaid,
  className = "btn",
}: {
  startPath: string;
  body?: unknown;
  label: string;
  name: string;
  color?: string;
  onPaid?: () => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const res = await api<CheckoutSession | { enrolled: true }>("POST", startPath, body ?? {});
            if ("enrolled" in res) {
              onPaid?.();
              return;
            }
            const outcome = await payForSession(res, { name, color });
            if (outcome === "paid") onPaid?.();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Please wait…" : label}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
