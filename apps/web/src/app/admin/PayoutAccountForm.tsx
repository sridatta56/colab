"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";

/** Super-admin sets the Razorpay Route linked account an institute is paid out to. */
export function PayoutAccountForm({ instituteId, current }: { instituteId: string; current: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const dirty = value.trim() !== (current ?? "");
  return (
    <form
      className="flex gap-1"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api("PATCH", `/institutes/${instituteId}`, { razorpayAccountId: value.trim() });
          router.refresh();
        } catch (err) {
          alert((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <input className="input w-40 py-1 font-mono text-xs" placeholder="acc_…" value={value} onChange={(e) => setValue(e.target.value)} />
      {dirty && <button className="btn px-2 py-1 text-xs" disabled={busy}>Save</button>}
    </form>
  );
}
