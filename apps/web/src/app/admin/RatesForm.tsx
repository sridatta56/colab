"use client";

import { Form } from "@/components/Form";

export function RatesForm(p: { commissionPct: number; gstPct: number; monthlyRupees: number; graceDays: number }) {
  return (
    <Form
      method="PATCH"
      path="/admin/settings"
      submitLabel="Save rates"
      layout="inline"
      resetOnSuccess={false}
      transform={(v) => ({
        commissionBps: Math.round(Number(v.commissionPct) * 100),
        gstBps: Math.round(Number(v.gstPct) * 100),
        monthlyFeePaise: v.monthlyFeePaise,
        graceDays: v.graceDays,
      })}
      fields={[
        { name: "commissionPct", label: "Commission %", type: "number", defaultValue: p.commissionPct, min: 0 },
        { name: "gstPct", label: "GST %", type: "number", defaultValue: p.gstPct, min: 0 },
        { name: "monthlyFeePaise", label: "Monthly fee before GST (₹)", type: "rupees", defaultValue: String(p.monthlyRupees) },
        { name: "graceDays", label: "Grace days", type: "number", defaultValue: p.graceDays, min: 0 },
      ]}
    />
  );
}
