import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMember } from "@/lib/page-auth";
import { getCourseDetail } from "@/lib/services/learning";
import { HttpError } from "@/lib/errors";
import { fmtDuration } from "@/lib/format";
import { BuyBox } from "./BuyBox";

export default async function CoursePage({ params }: { params: Promise<{ iid: string; cid: string }> }) {
  const { iid, cid } = await params;
  const { user, institute } = await pageMember(iid);
  const course = await getCourseDetail(user, cid).catch((e) => {
    if (e instanceof HttpError) notFound();
    throw e;
  });
  if (course.instituteId !== iid) notFound();
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <h1 className="text-2xl font-semibold">{course.title}</h1>
        {course.description && <p className="mt-2 whitespace-pre-wrap text-slate-600">{course.description}</p>}
        <div className="mt-6 space-y-4">
          {course.modules.map((m) => (
            <section key={m.id} className="card p-0">
              <h2 className="border-b border-slate-100 px-4 py-3 font-medium">{m.title}</h2>
              <ul className="divide-y divide-slate-100">
                {m.lessons.map((l) => {
                  const open = "url" in l || "content" in l;
                  const row = (
                    <div className="flex items-center justify-between px-4 py-3 text-sm">
                      <span className="flex items-center gap-2">
                        <span className={`h-4 w-4 rounded-full border ${l.completed ? "border-green-500 bg-green-500" : "border-slate-300"}`} />
                        {l.title}
                        {l.isPreview && !course.enrolled && <span className="badge bg-sky-100 text-sky-700">Preview</span>}
                      </span>
                      <span className="text-slate-400">{open ? fmtDuration(l.durationSec) || l.type.toLowerCase() : "🔒"}</span>
                    </div>
                  );
                  return <li key={l.id}>{open ? <Link href={`/learn/${iid}/lessons/${l.id}`} className="block hover:bg-slate-50">{row}</Link> : row}</li>;
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <aside>
        <div className="card sticky top-20">
          {course.enrolled ? (
            <>
              <div className="text-sm text-slate-500">Your progress</div>
              <div className="mt-1 text-2xl font-semibold">{course.progressPercent}%</div>
              <div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-green-500" style={{ width: `${course.progressPercent}%` }} /></div>
            </>
          ) : (
            <BuyBox courseId={cid} instituteName={institute.name} color={institute.brandColor} listPricePaise={course.pricePaise} />
          )}
        </div>
      </aside>
    </div>
  );
}
