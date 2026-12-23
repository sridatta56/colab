import Link from "next/link";
import { pageMember } from "@/lib/page-auth";
import { listCourses } from "@/lib/services/learning";
import { formatINR } from "@/lib/format";
import { Empty } from "@/components/Shell";

export default async function CoursesPage({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { user } = await pageMember(iid);
  const courses = await listCourses(user, iid);
  const mine = courses.filter((c) => c.enrolled);
  const others = courses.filter((c) => !c.enrolled);
  const Card = ({ c }: { c: (typeof courses)[number] }) => (
    <Link href={`/learn/${iid}/courses/${c.id}`} className="card flex flex-col overflow-hidden p-0 hover:border-indigo-300">
      <div className="aspect-video bg-gradient-to-br from-indigo-100 to-sky-100">
        {c.thumbnailUrl && <img src={c.thumbnailUrl} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="font-medium">{c.title}</div>
        <div className="mt-1 text-sm text-slate-500">{c.lessonCount} lessons</div>
        <div className="mt-auto pt-3">
          {c.enrolled ? (
            <div>
              <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-green-500" style={{ width: `${c.progressPercent}%` }} /></div>
              <div className="mt-1 text-xs text-slate-500">{c.progressPercent}% complete</div>
            </div>
          ) : (
            <span className="font-semibold">{c.studentPricePaise ? formatINR(c.studentPricePaise) : "Free"}</span>
          )}
        </div>
      </div>
    </Link>
  );
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-lg font-semibold">My courses</h2>
        {mine.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{mine.map((c) => <Card key={c.id} c={c} />)}</div> : <Empty>You haven't enrolled in a course yet.</Empty>}
      </section>
      {others.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Explore</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{others.map((c) => <Card key={c.id} c={c} />)}</div>
        </section>
      )}
    </div>
  );
}
