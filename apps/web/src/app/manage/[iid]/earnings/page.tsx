import Link from "next/link";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { fmtDateTime, formatINR } from "@/lib/format";
import { Empty, PageHeader, Stat } from "@/components/Shell";

export default async function Earnings({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  await pageStaff(iid);
  const where = { instituteId: iid, kind: "COURSE_PURCHASE" as const, status: "PAID" as const };
  const [totals, payments] = await Promise.all([
    db.payment.aggregate({ where, _sum: { amountPaise: true, institutePayoutPaise: true, commissionPaise: true, commissionGstPaise: true, discountPaise: true } }),
    db.payment.findMany({ where, orderBy: { paidAt: "desc" }, take: 200, include: { user: true, course: true } }),
  ]);
  const s = totals._sum;
  return (
    <>
      <PageHeader title="Earnings" subtitle="Payouts are transferred to your linked bank account by Razorpay, usually within 2 working days." />
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Collected from students" value={formatINR(s.amountPaise ?? 0)} />
        <Stat label="Platform commission" value={formatINR(s.commissionPaise ?? 0)} />
        <Stat label="GST on commission" value={formatINR(s.commissionGstPaise ?? 0)} />
        <Stat label="Your payout" value={formatINR(s.institutePayoutPaise ?? 0)} />
      </div>
      <div className="mt-6">
        {payments.length ? (
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead><tr><th>Date</th><th>Student</th><th>Course</th><th>Paid</th><th>Commission + GST</th><th>Your payout</th><th>Invoice</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{fmtDateTime(p.paidAt!)}</td>
                    <td>{p.user.name ?? p.user.phone}</td>
                    <td>{p.course?.title ?? "—"}</td>
                    <td>{formatINR(p.amountPaise)}</td>
                    <td className="text-slate-500">{formatINR(p.commissionPaise + p.commissionGstPaise)}</td>
                    <td className="font-medium">{formatINR(p.institutePayoutPaise)}</td>
                    <td><Link className="text-indigo-600" href={`/invoice/${p.id}`}>{p.invoiceNumber}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No sales yet.</Empty>
        )}
      </div>
    </>
  );
}
