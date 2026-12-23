import type { Institute, PlatformSettings } from "@prisma/client";
import type { FeeRates } from "@lms/shared";
import { db } from "./db";

export async function getSettings(): Promise<PlatformSettings> {
  return db.platformSettings.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} });
}

export function ratesOf(s: PlatformSettings): FeeRates {
  return { commissionBps: s.commissionBps, gstBps: s.gstBps, monthlyFeePaise: s.monthlyFeePaise };
}

/** Grace deadline after which an unpaid institute's store is paused. */
export function subscriptionDeadline(institute: Pick<Institute, "subscriptionPaidUntil">, s: PlatformSettings) {
  return new Date(institute.subscriptionPaidUntil.getTime() + s.graceDays * 86_400_000);
}

/** Whether students can currently buy from and use this institute. */
export function isInstituteOpen(institute: Pick<Institute, "status" | "subscriptionPaidUntil">, s: PlatformSettings, now = new Date()) {
  return institute.status === "ACTIVE" && now < subscriptionDeadline(institute, s);
}

/** Adds one calendar month, clamping to month end (31 Jan -> 28/29 Feb). */
export function addMonth(d: Date): Date {
  const r = new Date(d);
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, lastDay));
  return r;
}

/** Indian financial year label, e.g. 2026-27 for any date from 1 Apr 2026 to 31 Mar 2027. */
export function financialYear(d: Date): string {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}
