import Link from "next/link";
import { LogoutButton } from "./LogoutButton";

export function TopBar({ title, color, right }: { title: string; color?: string; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
          <span className="inline-block h-6 w-6 rounded-md" style={{ background: color ?? "#4f46e5" }} />
          {title}
        </Link>
        <div className="flex items-center gap-3 text-sm">
          {right}
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}

export function SideNav({ items }: { items: { href: string; label: string }[] }) {
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className="rounded-lg px-3 py-2 text-sm whitespace-nowrap text-slate-700 hover:bg-white hover:shadow-sm">
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</div>;
}
