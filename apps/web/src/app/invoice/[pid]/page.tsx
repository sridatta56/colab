import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageUser } from "@/lib/page-auth";
import { env } from "@/lib/env";
import { fmtDate, fmtDateTime, formatINR } from "@/lib/format";
import { PrintButton } from "./PrintButton";

/**
 * Receipt for a payment. For course purchases it shows the full split;
 * the platform's taxable supply is the commission (or the monthly fee).
 */
export default async function Invoice({ params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  const user = await pageUser(`/invoice/${pid}`);
  const p = await db.payment.findUnique({ where: { id: pid }, include: { user: true, course: true, institute: true } });
  if (!p || p.status !== "PAID") notFound();
  const staff = await db.membership.findFirst({ where: { userId: user.id, instituteId: p.instituteId, role: { in: ["OWNER", "TEACHER"] } } });
  if (p.userId !== user.id && !staff && !user.isSuperAdmin) notFound();
  const isSub = p.kind === "PLATFORM_SUBSCRIPTION";
  const row = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between py-1 ${strong ? "border-t border-slate-200 pt-2 font-semibold" : ""}`}><span>{label}</span><span>{value}</span></div>
  );
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="card space-y-6 print:border-0 print:shadow-none">
        <div className="flex justify-between">
          <div>
            <h1 className="text-xl font-bold">{isSub ? "Tax invoice" : "Payment receipt"}</h1>
            <p className="text-sm text-slate-500">{p.invoiceNumber} · {fmtDateTime(p.paidAt!)}</p>
          </div>
          <PrintButton />
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="font-medium text-slate-500">From</div>
            <div className="font-medium">{env.platformName}</div>
            {env.platformAddress && <div className="whitespace-pre-line">{env.platformAddress}</div>}
            {env.platformGstin && <div>GSTIN: {env.platformGstin}</div>}
            {!isSub && <div className="mt-2">on behalf of <b>{p.institute.name}</b>{p.institute.gstin && <> (GSTIN {p.institute.gstin})</>}</div>}
          </div>
          <div>
            <div className="font-medium text-slate-500">Billed to</div>
            <div>{isSub ? p.institute.name : (p.user.name ?? "Student")}</div>
            <div>+91 {p.user.phone}</div>
            {isSub && p.institute.gstin && <div>GSTIN: {p.institute.gstin}</div>}
          </div>
        </div>
        <div className="text-sm">
          {isSub ? (
            <>
              {row(`Internet handling charges (${p.periodStart ? fmtDate(p.periodStart) : ""} – ${p.periodEnd ? fmtDate(p.periodEnd) : ""})`, formatINR(p.netPricePaise))}
              {row(`GST @ ${p.gstBps / 100}%`, formatINR(p.commissionGstPaise))}
              {row("Total paid", formatINR(p.amountPaise), true)}
            </>
          ) : (
            <>
              {row(p.course?.title ?? "Course", formatINR(p.listPricePaise))}
              {p.discountPaise > 0 && row("Discount", `−${formatINR(p.discountPaise)}`)}
              {p.commissionMode === "ADD_TO_STUDENT" && (
                <>
                  {row(`Platform fee (${p.commissionBps / 100}%)`, formatINR(p.commissionPaise))}
                  {row(`GST on platform fee @ ${p.gstBps / 100}%`, formatINR(p.commissionGstPaise))}
                </>
              )}
              {row("Total paid", formatINR(p.amountPaise), true)}
            </>
          )}
        </div>
        {!isSub && (staff || user.isSuperAdmin) && (
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="mb-1 font-medium">Settlement (visible to institute only)</div>
            {row(`Platform commission @ ${p.commissionBps / 100}%`, formatINR(p.commissionPaise))}
            {row(`GST on commission @ ${p.gstBps / 100}%`, formatINR(p.commissionGstPaise))}
            {row("Institute payout", formatINR(p.institutePayoutPaise), true)}
          </div>
        )}
        <p className="text-xs text-slate-400">Payment ID: {p.gatewayPaymentId}</p>
      </div>
    </main>
  );
}
