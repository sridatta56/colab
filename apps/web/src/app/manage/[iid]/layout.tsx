import Link from "next/link";
import { pageStaff } from "@/lib/page-auth";
import { getSettings, isInstituteOpen, subscriptionDeadline } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { SideNav, TopBar } from "@/components/Shell";

export default async function ManageLayout({ children, params }: { children: React.ReactNode; params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { institute, membership } = await pageStaff(iid);
  const settings = await getSettings();
  const open = isInstituteOpen(institute, settings);
  const overdue = institute.subscriptionPaidUntil < new Date();
  const isOwner = membership.role === "OWNER";
  const base = `/manage/${iid}`;
  const items = [
    { href: base, label: "Overview" },
    { href: `${base}/courses`, label: "Courses" },
    { href: `${base}/batches`, label: "Batches & live" },
    { href: `${base}/tests`, label: "Tests" },
    { href: `${base}/students`, label: "People" },
    { href: `${base}/coupons`, label: "Coupons" },
    { href: `${base}/earnings`, label: "Earnings" },
    ...(isOwner ? [{ href: `${base}/settings`, label: "Settings" }, { href: `${base}/subscription`, label: "Subscription" }] : []),
  ];
  return (
    <>
      <TopBar title={institute.name} color={institute.brandColor} right={<Link href={`/learn/${iid}`} className="text-slate-600 hover:text-slate-900">Student view</Link>} />
      {(overdue || institute.status !== "ACTIVE") && (
        <div className={`px-4 py-2 text-center text-sm ${open ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}>
          {institute.status !== "ACTIVE"
            ? "This institute has been suspended by the platform. Contact support."
            : open
              ? `Your monthly platform fee is due. Pay by ${fmtDate(subscriptionDeadline(institute, settings))} to keep selling courses.`
              : "Your store is paused because the monthly platform fee is unpaid. Students cannot buy courses."}{" "}
          {isOwner && institute.status === "ACTIVE" && <Link href={`${base}/subscription`} className="font-medium underline">Pay now</Link>}
        </div>
      )}
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-48 md:shrink-0">
          <SideNav items={items} />
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </>
  );
}
