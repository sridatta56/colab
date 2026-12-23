import { notFound } from "next/navigation";
import { pageMember } from "@/lib/page-auth";
import { getResult, leaderboard } from "@/lib/services/tests";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { Stat } from "@/components/Shell";

export default async function ResultPage({ params }: { params: Promise<{ iid: string; aid: string }> }) {
  const { iid, aid } = await params;
  const { user } = await pageMember(iid);
  const result = await getResult(user, aid).catch((e) => {
    if (e instanceof HttpError) notFound();
    throw e;
  });
  const attempt = await db.testAttempt.findUniqueOrThrow({ where: { id: aid }, select: { testId: true } });
  const board = await leaderboard(attempt.testId, 10);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{result.testTitle}: result</h1>
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Score" value={`${result.score} / ${result.totalMarks}`} />
        <Stat label="Rank" value={`${result.rank} of ${result.outOf}`} />
        <Stat label="Correct · Wrong" value={`${result.correct} · ${result.wrong}`} />
        <Stat label="Skipped" value={result.skipped} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {result.questions.map((q, i) => {
            const status = q.chosenIndex === null ? "Skipped" : q.chosenIndex === q.correctIndex ? "Correct" : "Wrong";
            return (
              <div key={q.id} className="card">
                <div className="flex justify-between gap-2">
                  <p className="font-medium whitespace-pre-wrap">Q{i + 1}. {q.text}</p>
                  <span className={`badge h-fit ${status === "Correct" ? "bg-green-100 text-green-700" : status === "Wrong" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>{status}</span>
                </div>
                <ol className="mt-2 space-y-1 text-sm">
                  {q.options.map((o, j) => (
                    <li key={j} className={j === q.correctIndex ? "font-medium text-green-700" : j === q.chosenIndex ? "text-red-600 line-through" : "text-slate-600"}>
                      {String.fromCharCode(65 + j)}. {o}
                    </li>
                  ))}
                </ol>
                {q.explanation && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm text-slate-600">{q.explanation}</p>}
              </div>
            );
          })}
        </div>
        <section className="card h-fit">
          <h2 className="mb-3 font-semibold">Top 10</h2>
          <ol className="space-y-1 text-sm">
            {board.map((r) => <li key={r.rank} className="flex justify-between"><span>{r.rank}. {r.name}</span><span className="font-medium">{r.score}</span></li>)}
          </ol>
        </section>
      </div>
    </div>
  );
}
