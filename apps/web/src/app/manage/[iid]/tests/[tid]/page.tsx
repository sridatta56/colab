import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { leaderboard } from "@/lib/services/tests";
import { PageHeader } from "@/components/Shell";
import { ActionButton } from "@/components/ActionButton";
import { QuestionForm } from "./QuestionForm";

export default async function TestEditor({ params }: { params: Promise<{ iid: string; tid: string }> }) {
  const { iid, tid } = await params;
  await pageStaff(iid);
  const test = await db.test.findFirst({
    where: { id: tid, instituteId: iid },
    include: { questions: { orderBy: { position: "asc" } }, _count: { select: { attempts: true } } },
  });
  if (!test) notFound();
  const board = await leaderboard(tid, 100);
  const locked = test._count.attempts > 0;
  return (
    <>
      <PageHeader
        title={test.title}
        subtitle={`${test.durationMin} min · +${test.marksPerQuestion} / −${test.negativeMarks} · ${test.questions.length} questions`}
        action={
          <div className="flex gap-2">
            <ActionButton method="PATCH" path={`/tests/${tid}`} body={{ published: !test.published }} className={test.published ? "btn-secondary" : "btn"}>
              {test.published ? "Unpublish" : "Publish"}
            </ActionButton>
            <ActionButton method="DELETE" path={`/tests/${tid}`} confirm="Delete this test and all attempts?" className="btn-danger">Delete</ActionButton>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {test.questions.map((q, i) => (
            <div key={q.id} className="card">
              <div className="flex justify-between gap-2">
                <p className="font-medium whitespace-pre-wrap">Q{i + 1}. {q.text}</p>
                {!locked && <ActionButton method="DELETE" path={`/questions/${q.id}`} className="btn-danger">Delete</ActionButton>}
              </div>
              <ol className="mt-2 space-y-1 text-sm">
                {q.options.map((o, j) => (
                  <li key={j} className={j === q.correctIndex ? "font-medium text-green-700" : "text-slate-600"}>
                    {String.fromCharCode(65 + j)}. {o} {j === q.correctIndex && "✓"}
                  </li>
                ))}
              </ol>
              {q.explanation && <p className="mt-2 text-sm text-slate-500">Explanation: {q.explanation}</p>}
            </div>
          ))}
          {locked ? (
            <p className="text-sm text-slate-500">Students have attempted this test, so questions are locked.</p>
          ) : (
            <div className="card"><h2 className="mb-3 font-semibold">Add question</h2><QuestionForm testId={tid} /></div>
          )}
        </div>
        <section className="card h-fit">
          <h2 className="mb-3 font-semibold">Leaderboard</h2>
          {board.length ? (
            <ol className="space-y-1 text-sm">
              {board.map((r) => (
                <li key={r.rank} className="flex justify-between"><span>{r.rank}. {r.name}</span><span className="font-medium">{r.score}</span></li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-500">No submissions yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
