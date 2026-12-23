"use client";

import { Form } from "@/components/Form";

export function CouponForm({ instituteId }: { instituteId: string }) {
  return (
    <Form
      method="POST"
      path={`/institutes/${instituteId}/coupons`}
      submitLabel="Create coupon"
      layout="inline"
      transform={(v) => ({
        code: v.code,
        type: v.type,
        // Percent is stored in basis points, flat in paise.
        value: v.type === "PERCENT" ? Math.round(Number(v.amount) * 100) : Math.round(Number(v.amount) * 100),
        maxUses: v.maxUses || null,
        expiresAt: v.expiresAt ? new Date(`${v.expiresAt}T23:59:59+05:30`).toISOString() : null,
      })}
      fields={[
        { name: "code", label: "Code", required: true, placeholder: "DIWALI20" },
        { name: "type", label: "Type", type: "select", options: [{ value: "PERCENT", label: "% off" }, { value: "FLAT", label: "₹ off" }] },
        { name: "amount", label: "Amount", type: "number", required: true, min: 1 },
        { name: "maxUses", label: "Max uses", type: "number", min: 1 },
        { name: "expiresAt", label: "Valid until", type: "date" },
      ]}
    />
  );
}
