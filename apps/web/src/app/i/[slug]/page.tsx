import Link from "next/link";
import { notFound } from "next/navigation";
import { computeCheckout, formatINR } from "@lms/shared";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSettings, isInstituteOpen, ratesOf } from "@/lib/settings";

/** Public storefront for an institute. */
export default async function InstitutePublic({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const institute = await db.institute.findUnique({
    where: { slug },
    include: { courses: { where: { published: true }, orderBy: { createdAt: "desc" } } },
  });
  if (!institute) notFound();
  const [settings, user] = await Promise.all([getSettings(), getCurrentUser()]);
  const open = isInstituteOpen(institute, settings);
  const member = user ? await db.membership.findUnique({ where: { userId_instituteId: { userId: user.id, instituteId: institute.id } } }) : null;
  const target = `/learn/${institute.id}`;
  return (
    <main>
      <header className="py-16 text-center text-white" style={{ background: institute.brandColor }}>
        {institute.logoUrl && <img src={institute.logoUrl} alt="" className="mx-auto mb-4 h-16 w-16 rounded-xl bg-white object-contain p-1" />}
        <h1 className="text-3xl font-bold">{institute.name}</h1>
        {institute.tagline && <p className="mt-2 opacity-90">{institute.tagline}</p>}
        <div className="mt-6">
          {member ? (
            <Link href={target} className="rounded-lg bg-white px-5 py-2.5 font-medium text-slate-900">Go to my classes</Link>
          ) : (
            <p className="text-sm opacity-90">
              Join with code <span className="rounded bg-white/20 px-2 py-0.5 font-mono font-semibold">{institute.joinCode}</span> after you{" "}
              <Link href={`/login?next=/dashboard`} className="underline">log in</Link>
            </p>
          )}
        </div>
      </header>
      <section className="mx-auto max-w-5xl px-4 py-10">
        {!open && <p className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Enrolments are temporarily closed.</p>}
        <h2 className="mb-4 text-xl font-semibold">Courses</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {institute.courses.map((c) => (
            <div key={c.id} className="card">
              <div className="font-medium">{c.title}</div>
              <p className="mt-1 line-clamp-3 text-sm text-slate-600">{c.description}</p>
              <div className="mt-3 font-semibold">
                {c.pricePaise ? formatINR(computeCheckout(c.pricePaise, institute.commissionMode, ratesOf(settings)).studentPaysPaise) : "Free"}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
