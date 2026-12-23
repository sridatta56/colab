"use client";

import { useEffect, useState } from "react";
import { formatINR } from "@lms/shared";
import { payForSession, type CheckoutSession } from "@/components/Checkout";

type Session = CheckoutSession & { status: string; instituteName: string; brandColor: string };

/** Only deep links back into our app are allowed as return targets. */
function safeReturn(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return ["lmsapp:", "exp:", "exps:"].includes(u.protocol) ? raw : null;
  } catch {
    return null;
  }
}

export function PayHandoff({ paymentId }: { paymentId: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "paying" | "paid" | "cancelled" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    const ret = safeReturn(new URLSearchParams(window.location.search).get("return"));
    setToken(t);
    setReturnTo(ret);
    fetch(`/api/v1/payments/${paymentId}/checkout`, { headers: t ? { authorization: `Bearer ${t}` } : {} })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load payment");
        setSession(d);
        setStatus(d.status === "PAID" ? "paid" : "ready");
      })
      .catch((e) => (setError(e.message), setStatus("error")));
  }, [paymentId]);

  const goBack = (result: string) => {
    if (returnTo) window.location.href = `${returnTo}${returnTo.includes("?") ? "&" : "?"}status=${result}&paymentId=${paymentId}`;
  };

  useEffect(() => {
    if (status === "paid") goBack("paid");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function pay() {
    if (!session) return;
    setStatus("paying");
    try {
      const outcome = await payForSession(session, {
        name: session.instituteName,
        color: session.brandColor,
        verify: async (body) => {
          const r = await fetch(`/api/v1/payments/${paymentId}/verify`, {
            method: "POST",
            headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify(body),
          });
          const d = await r.json();
          if (!r.ok) throw new Error(d.error ?? "Verification failed");
          return d;
        },
      });
      setStatus(outcome === "paid" ? "paid" : "ready");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }

  if (status === "loading") return <p className="text-slate-500">Loading payment…</p>;
  if (status === "error") return <p className="text-red-600">{error}</p>;
  if (status === "paid") return <div><p className="text-lg font-semibold text-green-700">Payment successful</p><p className="mt-2 text-sm text-slate-500">You can return to the app.</p></div>;
  return (
    <div>
      <p className="text-sm text-slate-500">{session!.instituteName}</p>
      <h1 className="mt-1 text-lg font-semibold">{session!.description}</h1>
      <p className="mt-4 text-3xl font-bold">{formatINR(session!.amountPaise)}</p>
      <button className="btn mt-6 w-full" onClick={pay} disabled={status === "paying"}>{status === "paying" ? "Processing…" : "Pay now"}</button>
      {returnTo && <button className="mt-3 text-sm text-slate-500" onClick={() => goBack("cancelled")}>Cancel and return to app</button>}
    </div>
  );
}
