import Link from "next/link";
import { db } from "@/lib/db";
import { pageMember } from "@/lib/page-auth";
import { fmtDateTime, formatINR } from "@/lib/format";
import { Empty } from "@/components/Shell";

export default async function MyPayments({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { user } = await pageMember(iid);
  const payments = await db.payment.findMany({
    where: { userId: user.id, instituteId: iid, kind: "COURSE_PURCHASE", status: "PAID" },
    include: { course: true },
    orderBy: { paidAt: "desc" },
  });
  if (!payments.length) return <Empty>No payments yet.</Empty>;
  return (
    <div className="card overflow-x-auto p-0">
      <table className="table">
        <thead><tr><th>Date</th><th>Course</th><th>Amount</th><th>Receipt</th></tr></thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p.id}>
              <td>{fmtDateTime(p.paidAt!)}</td>
              <td>{p.course?.title}</td>
              <td>{formatINR(p.amountPaise)}</td>
              <td><Link className="text-indigo-600" href={`/invoice/${p.id}`}>{p.invoiceNumber}</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
