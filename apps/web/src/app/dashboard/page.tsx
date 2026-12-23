import Link from "next/link";
import { db } from "@/lib/db";
import { pageUser } from "@/lib/page-auth";
import { TopBar } from "@/components/Shell";
import { Form } from "@/components/Form";
import { JoinedRedirect } from "./JoinedRedirect";

export default async function Dashboard() {
  const user = await pageUser("/dashboard");
  const memberships = await db.membership.findMany({
    where: { userId: user.id },
    include: { institute: true },
    orderBy: { createdAt: "asc" },
  });
  const teaching = memberships.filter((m) => m.role !== "STUDENT");
  const learning = memberships.filter((m) => m.role === "STUDENT");

  return (
    <>
      <TopBar title={process.env.PLATFORM_NAME ?? "EduPlatform"} right={user.isSuperAdmin && <Link href="/admin" className="font-medium text-indigo-600">Platform admin</Link>} />
      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8">
        <h1 className="text-2xl font-semibold">Hi {user.name ?? "there"}</h1>

        {teaching.length > 0 && (
          <section>
            <h2 className="mb-3 font-semibold text-slate-700">Institutes you manage</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {teaching.map((m) => (
                <Link key={m.id} href={`/manage/${m.instituteId}`} className="card flex items-center gap-3 hover:border-indigo-300">
                  <span className="h-10 w-10 rounded-lg" style={{ background: m.institute.brandColor }} />
                  <div>
                    <div className="font-medium">{m.institute.name}</div>
                    <div className="text-xs text-slate-500">{m.role === "OWNER" ? "Owner" : "Teacher"}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-3 font-semibold text-slate-700">Learning</h2>
          {learning.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {learning.map((m) => (
                <Link key={m.id} href={`/learn/${m.instituteId}`} className="card flex items-center gap-3 hover:border-indigo-300">
                  <span className="h-10 w-10 rounded-lg" style={{ background: m.institute.brandColor }} />
                  <div className="font-medium">{m.institute.name}</div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">You haven't joined any institute yet.</p>
          )}
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="card">
            <h2 className="mb-3 font-semibold">Join an institute</h2>
            <JoinedRedirect>
              <Form method="POST" path="/institutes/join" submitLabel="Join" fields={[{ name: "code", label: "Institute code", placeholder: "e.g. 7KQ2MX", required: true, help: "Ask your teacher for the code." }]} />
            </JoinedRedirect>
          </section>
          <section className="card">
            <h2 className="mb-3 font-semibold">Start teaching</h2>
            <JoinedRedirect create>
              <Form method="POST" path="/institutes" submitLabel="Create institute" fields={[{ name: "name", label: "Institute name", placeholder: "e.g. Sharma Classes", required: true }]} />
            </JoinedRedirect>
          </section>
        </div>
      </main>
    </>
  );
}
