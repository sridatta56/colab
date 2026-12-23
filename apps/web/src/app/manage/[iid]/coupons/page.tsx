import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { fmtDate, formatINR } from "@/lib/format";
import { PageHeader } from "@/components/Shell";
import { ActionButton } from "@/components/ActionButton";
import { CouponForm } from "./CouponForm";

export default async function Coupons({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  await pageStaff(iid);
  const coupons = await db.coupon.findMany({ where: { instituteId: iid }, orderBy: { code: "asc" } });
  return (
    <>
      <PageHeader title="Coupons" subtitle="Discounts apply to the course price. Platform commission is calculated on the discounted price." />
      <div className="card mb-6"><CouponForm instituteId={iid} /></div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Expires</th><th /></tr></thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.id} className={c.active ? "" : "opacity-50"}>
                <td className="font-mono font-medium">{c.code}</td>
                <td>{c.type === "PERCENT" ? `${c.value / 100}%` : formatINR(c.value)}</td>
                <td>{c.usedCount}{c.maxUses ? ` / ${c.maxUses}` : ""}</td>
                <td>{c.expiresAt ? fmtDate(c.expiresAt) : "Never"}</td>
                <td className="text-right">
                  <ActionButton method="PATCH" path={`/coupons/${c.id}`} body={{ active: !c.active }}>{c.active ? "Disable" : "Enable"}</ActionButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
