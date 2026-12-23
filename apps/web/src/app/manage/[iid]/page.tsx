import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { formatINR, fmtDateTime } from "@/lib/format";
import { PageHeader, Stat } from "@/components/Shell";

export default async function Overview({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { institute } = await pageStaff(iid);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [students, courses, month, upcoming] = await Promise.all([
    db.membership.count({ where: { instituteId: iid, role: "STUDENT" } }),
    db.course.count({ where: { instituteId: iid } }),
    db.payment.aggregate({
      where: { instituteId: iid, kind: "COURSE_PURCHASE", status: "PAID", paidAt: { gte: monthStart } },
      _sum: { amountPaise: true, institutePayoutPaise: true },
      _count: true,
    }),
    db.liveClass.findMany({
      where: { batch: { instituteId: iid }, startsAt: { gte: new Date() } },
      include: { batch: true },
      orderBy: { startsAt: "asc" },
      take: 5,
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={
          <>
            Students join with code <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-800">{institute.joinCode}</span>
          </>
        }
      />
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Students" value={students} />
        <Stat label="Courses" value={courses} />
        <Stat label="Sales this month" value={month._count} />
        <Stat label="Your payout this month" value={formatINR(month._sum.institutePayoutPaise ?? 0)} hint={`Collected ${formatINR(month._sum.amountPaise ?? 0)}`} />
      </div>
      <section className="card mt-6">
        <h2 className="mb-3 font-semibold">Upcoming live classes</h2>
        {upcoming.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {upcoming.map((c) => (
              <li key={c.id} className="flex justify-between py-2">
                <span>{c.title} <span className="text-slate-500">· {c.batch.name}</span></span>
                <span className="text-slate-500">{fmtDateTime(c.startsAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Nothing scheduled.</p>
        )}
      </section>
    </>
  );
}
