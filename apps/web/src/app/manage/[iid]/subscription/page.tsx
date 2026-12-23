import Link from "next/link";
import { computeMonthlyFee } from "@lms/shared";
import { db } from "@/lib/db";
import { pageOwner } from "@/lib/page-auth";
import { getSettings, isInstituteOpen, ratesOf, subscriptionDeadline } from "@/lib/settings";
import { fmtDate, formatINR } from "@/lib/format";
import { PageHeader } from "@/components/Shell";
import { RefreshingPayButton } from "./RefreshingPayButton";

export default async function Subscription({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { institute } = await pageOwner(iid);
  const settings = await getSettings();
  const fee = computeMonthlyFee(ratesOf(settings));
  const paidUp = institute.subscriptionPaidUntil > new Date();
  const open = isInstituteOpen(institute, settings);
  const history = await db.payment.findMany({
    where: { instituteId: iid, kind: "PLATFORM_SUBSCRIPTION", status: "PAID" },
    orderBy: { paidAt: "desc" },
  });
  return (
    <>
      <PageHeader title="Platform subscription" />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card">
          <div className="text-sm text-slate-500">Status</div>
          <div className={`mt-1 text-lg font-semibold ${paidUp ? "text-green-700" : open ? "text-amber-700" : "text-red-700"}`}>
            {paidUp ? `Active until ${fmtDate(institute.subscriptionPaidUntil)}` : open ? `Due. Pay by ${fmtDate(subscriptionDeadline(institute, settings))}` : "Store paused: payment overdue"}
          </div>
          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between"><dt>Internet handling charges (monthly)</dt><dd>{formatINR(fee.feePaise)}</dd></div>
            <div className="flex justify-between"><dt>GST @ {settings.gstBps / 100}%</dt><dd>{formatINR(fee.gstPaise)}</dd></div>
            <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold"><dt>Total</dt><dd>{formatINR(fee.totalPaise)}</dd></div>
          </dl>
          <div className="mt-4">
            <RefreshingPayButton startPath={`/institutes/${iid}/subscription/checkout`} label={`Pay ${formatINR(fee.totalPaise)} for 1 month`} name={process.env.PLATFORM_NAME ?? "EduPlatform"} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Paying early adds a month after your current end date.</p>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Payment history</h2>
          {history.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {history.map((p) => (
                <li key={p.id} className="flex justify-between py-2">
                  <span>{p.periodStart && fmtDate(p.periodStart)} – {p.periodEnd && fmtDate(p.periodEnd)}</span>
                  <Link className="text-indigo-600" href={`/invoice/${p.id}`}>{formatINR(p.amountPaise)} · {p.invoiceNumber}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No payments yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
