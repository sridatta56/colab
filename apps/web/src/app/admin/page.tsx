import Link from "next/link";
import { notFound } from "next/navigation";
import { computeMonthlyFee } from "@lms/shared";
import { db } from "@/lib/db";
import { pageUser } from "@/lib/page-auth";
import { getSettings, isInstituteOpen, ratesOf } from "@/lib/settings";
import { fmtDate, formatINR } from "@/lib/format";
import { PageHeader, Stat, TopBar } from "@/components/Shell";
import { ActionButton } from "@/components/ActionButton";
import { RatesForm } from "./RatesForm";
import { PayoutAccountForm } from "./PayoutAccountForm";

export default async function AdminPage() {
  const user = await pageUser("/admin");
  if (!user.isSuperAdmin) notFound();
  const settings = await getSettings();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [sales, salesMonth, subs, subsMonth, institutes] = await Promise.all([
    db.payment.aggregate({ where: { kind: "COURSE_PURCHASE", status: "PAID" }, _sum: { amountPaise: true, commissionPaise: true, commissionGstPaise: true, institutePayoutPaise: true }, _count: true }),
    db.payment.aggregate({ where: { kind: "COURSE_PURCHASE", status: "PAID", paidAt: { gte: monthStart } }, _sum: { amountPaise: true, commissionPaise: true, commissionGstPaise: true } }),
    db.payment.aggregate({ where: { kind: "PLATFORM_SUBSCRIPTION", status: "PAID" }, _sum: { netPricePaise: true, commissionGstPaise: true, amountPaise: true } }),
    db.payment.aggregate({ where: { kind: "PLATFORM_SUBSCRIPTION", status: "PAID", paidAt: { gte: monthStart } }, _sum: { amountPaise: true } }),
    db.institute.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        members: { where: { role: "OWNER" }, include: { user: true }, take: 1 },
        _count: { select: { courses: true, members: true } },
      },
    }),
  ]);
  const perInstitute = await db.payment.groupBy({
    by: ["instituteId"],
    where: { kind: "COURSE_PURCHASE", status: "PAID" },
    _sum: { amountPaise: true, platformRevenuePaise: true },
  });
  const gmv = new Map(perInstitute.map((r) => [r.instituteId, r._sum]));
  const fee = computeMonthlyFee(ratesOf(settings));

  return (
    <>
      <TopBar title={`${process.env.PLATFORM_NAME ?? "EduPlatform"} admin`} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <PageHeader title="Platform overview" />
        <div className="grid gap-4 md:grid-cols-4">
          <Stat label="Course sales (all time)" value={formatINR(sales._sum.amountPaise ?? 0)} hint={`${sales._count} payments`} />
          <Stat label="Commission earned" value={formatINR(sales._sum.commissionPaise ?? 0)} hint={`This month ${formatINR(salesMonth._sum.commissionPaise ?? 0)}`} />
          <Stat label="Subscription fees" value={formatINR(subs._sum.netPricePaise ?? 0)} hint={`This month ${formatINR(subsMonth._sum.amountPaise ?? 0)} incl. GST`} />
          <Stat
            label="GST collected (to remit)"
            value={formatINR((sales._sum.commissionGstPaise ?? 0) + (subs._sum.commissionGstPaise ?? 0))}
            hint="On commission + subscription fees"
          />
        </div>

        <section className="card">
          <h2 className="mb-1 font-semibold">Fee rates</h2>
          <p className="mb-4 text-sm text-slate-500">
            Currently {settings.commissionBps / 100}% commission, {settings.gstBps / 100}% GST, {formatINR(fee.feePaise)} + GST = {formatINR(fee.totalPaise)} monthly. Changes apply to new payments only.
          </p>
          <RatesForm commissionPct={settings.commissionBps / 100} gstPct={settings.gstBps / 100} monthlyRupees={settings.monthlyFeePaise / 100} graceDays={settings.graceDays} />
        </section>

        <section className="card overflow-x-auto p-0">
          <h2 className="px-5 pt-5 pb-3 font-semibold">Institutes ({institutes.length})</h2>
          <table className="table">
            <thead><tr><th>Institute</th><th>Owner</th><th>Members</th><th>Sales</th><th>Your revenue</th><th>Paid until</th><th>Payouts</th><th /></tr></thead>
            <tbody>
              {institutes.map((i) => {
                const open = isInstituteOpen(i, settings);
                const g = gmv.get(i.id);
                return (
                  <tr key={i.id}>
                    <td>
                      <Link href={`/manage/${i.id}`} className="font-medium text-indigo-600">{i.name}</Link>
                      <div className="text-xs text-slate-400">{i.commissionMode === "ADD_TO_STUDENT" ? "Commission on student" : "Commission from institute"}</div>
                    </td>
                    <td>{i.members[0]?.user.name ?? "—"}<div className="text-xs text-slate-400">{i.members[0]?.user.phone}</div></td>
                    <td>{i._count.members}</td>
                    <td>{formatINR(g?.amountPaise ?? 0)}</td>
                    <td>{formatINR(g?.platformRevenuePaise ?? 0)}</td>
                    <td className={open ? "" : "text-red-600"}>{fmtDate(i.subscriptionPaidUntil)}{i.status === "SUSPENDED" && <div className="text-xs">Suspended</div>}</td>
                    <td><PayoutAccountForm instituteId={i.id} current={i.razorpayAccountId} /></td>
                    <td className="text-right">
                      <ActionButton
                        method="PATCH"
                        path={`/admin/institutes/${i.id}`}
                        body={{ status: i.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }}
                        confirm={i.status === "ACTIVE" ? `Suspend ${i.name}? Students won't be able to buy courses.` : undefined}
                        className={i.status === "ACTIVE" ? "btn-danger" : "btn-secondary"}
                      >
                        {i.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                      </ActionButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </>
  );
}
