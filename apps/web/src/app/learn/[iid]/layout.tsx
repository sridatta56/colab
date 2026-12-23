import Link from "next/link";
import { pageMember } from "@/lib/page-auth";
import { TopBar } from "@/components/Shell";

export default async function LearnLayout({ children, params }: { children: React.ReactNode; params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { institute, membership } = await pageMember(iid);
  const base = `/learn/${iid}`;
  const tabs = [
    { href: base, label: "Courses" },
    { href: `${base}/live`, label: "Live classes" },
    { href: `${base}/tests`, label: "Tests" },
    { href: `${base}/payments`, label: "Payments" },
  ];
  return (
    <>
      <TopBar
        title={institute.name}
        color={institute.brandColor}
        right={membership.role !== "STUDENT" && <Link href={`/manage/${iid}`} className="text-slate-600 hover:text-slate-900">Manage</Link>}
      />
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} className="border-b-2 border-transparent px-3 py-3 text-sm whitespace-nowrap text-slate-600 hover:border-slate-300 hover:text-slate-900">{t.label}</Link>
          ))}
        </div>
      </nav>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
