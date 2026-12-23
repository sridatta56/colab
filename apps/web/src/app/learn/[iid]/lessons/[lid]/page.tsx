import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageMember } from "@/lib/page-auth";
import { getCourseDetail } from "@/lib/services/learning";
import { videoEmbedUrl } from "@/lib/format";
import { MarkComplete } from "./MarkComplete";

export default async function LessonPage({ params }: { params: Promise<{ iid: string; lid: string }> }) {
  const { iid, lid } = await params;
  const { user } = await pageMember(iid);
  const lessonRow = await db.lesson.findUnique({ where: { id: lid }, include: { module: { include: { course: true } } } });
  if (!lessonRow || lessonRow.module.course.instituteId !== iid) notFound();
  const course = await getCourseDetail(user, lessonRow.module.courseId);
  const flat = course.modules.flatMap((m) => m.lessons);
  const idx = flat.findIndex((l) => l.id === lid);
  const lesson = flat[idx];
  if (!lesson || !("url" in lesson || "content" in lesson)) notFound(); // locked
  const next = flat.slice(idx + 1).find((l) => "url" in l || "content" in l);
  const embed = lesson.type === "VIDEO" && lesson.url ? videoEmbedUrl(lesson.url) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <div className="lg:col-span-3">
        <Link href={`/learn/${iid}/courses/${course.id}`} className="text-sm text-indigo-600">← {course.title}</Link>
        <h1 className="mt-2 mb-4 text-xl font-semibold">{lesson.title}</h1>
        {lesson.type === "VIDEO" && lesson.url && (
          <div className="aspect-video overflow-hidden rounded-xl bg-black">
            {embed ? (
              <iframe src={embed} className="h-full w-full" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            ) : (
              <video src={lesson.url} controls controlsList="nodownload" className="h-full w-full" />
            )}
          </div>
        )}
        {lesson.type === "PDF" && lesson.url && (
          <div>
            <iframe src={lesson.url} className="h-[75vh] w-full rounded-xl border border-slate-200 bg-white" />
            <a href={lesson.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-indigo-600">Open PDF in new tab</a>
          </div>
        )}
        {lesson.type === "TEXT" && <article className="card whitespace-pre-wrap leading-relaxed">{lesson.content}</article>}
        <div className="mt-4 flex items-center justify-between">
          {course.enrolled ? <MarkComplete lessonId={lid} completed={lesson.completed} /> : <span />}
          {next && <Link href={`/learn/${iid}/lessons/${next.id}`} className="btn-secondary">Next: {next.title} →</Link>}
        </div>
      </div>
      <aside className="card h-fit p-0">
        {course.modules.map((m) => (
          <div key={m.id}>
            <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">{m.title}</div>
            {m.lessons.map((l) => {
              const open = "url" in l || "content" in l;
              const cls = `block px-3 py-2 text-sm ${l.id === lid ? "bg-indigo-50 font-medium text-indigo-700" : open ? "hover:bg-slate-50" : "text-slate-400"}`;
              return open ? <Link key={l.id} href={`/learn/${iid}/lessons/${l.id}`} className={cls}>{l.completed ? "✓ " : ""}{l.title}</Link> : <div key={l.id} className={cls}>🔒 {l.title}</div>;
            })}
          </div>
        ))}
      </aside>
    </div>
  );
}
