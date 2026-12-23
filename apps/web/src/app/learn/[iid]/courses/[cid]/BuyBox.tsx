"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatINR, type CheckoutBreakdown } from "@lms/shared";
import { api } from "@/components/api";
import { PayButton } from "@/components/Checkout";

export function BuyBox({ courseId, instituteName, color, listPricePaise }: { courseId: string; instituteName: string; color: string; listPricePaise: number }) {
  const router = useRouter();
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState<string | undefined>();
  const [quote, setQuote] = useState<CheckoutBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<CheckoutBreakdown>("POST", `/courses/${courseId}/quote`, { coupon: applied })
      .then((q) => (setQuote(q), setError(null)))
      .catch((e) => {
        setError(e.message);
        setApplied(undefined);
      });
  }, [courseId, applied]);

  if (!quote) return <div className="text-sm text-slate-500">{error ?? "Loading price…"}</div>;
  const free = quote.studentPaysPaise === 0;
  const added = quote.commissionMode === "ADD_TO_STUDENT" && !free;
  return (
    <div className="space-y-3">
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between"><dt>Course price</dt><dd>{listPricePaise ? formatINR(listPricePaise) : "Free"}</dd></div>
        {quote.discountPaise > 0 && <div className="flex justify-between text-green-700"><dt>Coupon {applied}</dt><dd>−{formatINR(quote.discountPaise)}</dd></div>}
        {added && (
          <>
            <div className="flex justify-between text-slate-500"><dt>Platform fee</dt><dd>{formatINR(quote.commissionPaise)}</dd></div>
            <div className="flex justify-between text-slate-500"><dt>GST on platform fee</dt><dd>{formatINR(quote.commissionGstPaise)}</dd></div>
          </>
        )}
        <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-semibold"><dt>Total</dt><dd>{free ? "Free" : formatINR(quote.studentPaysPaise)}</dd></div>
      </dl>
      {listPricePaise > 0 && (
        <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), setApplied(coupon.trim().toUpperCase() || undefined))}>
          <input className="input" placeholder="Coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value)} />
          <button className="btn-secondary">Apply</button>
        </form>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <PayButton
        className="btn w-full"
        startPath={`/courses/${courseId}/checkout`}
        body={{ coupon: applied }}
        label={free ? "Enrol for free" : `Buy now · ${formatINR(quote.studentPaysPaise)}`}
        name={instituteName}
        color={color}
        onPaid={() => router.refresh()}
      />
    </div>
  );
}
