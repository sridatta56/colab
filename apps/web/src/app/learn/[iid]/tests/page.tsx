import Link from "next/link";
import { pageMember } from "@/lib/page-auth";
import { listTests } from "@/lib/services/tests";
import { Empty } from "@/components/Shell";

export default async function TestsPage({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { user } = await pageMember(iid);
  const tests = await listTests(user, iid);
  if (!tests.length) return <Empty>No tests available yet.</Empty>;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {tests.map((t) => (
        <div key={t.id} className="card flex items-center justify-between gap-3">
          <div>
            <div className="font-medium">{t.title}</div>
            <div className="text-sm text-slate-500">{t.questionCount} questions · {t.durationMin} min · {t.totalMarks} marks</div>
          </div>
          {t.attempt?.submitted ? (
            <Link href={`/learn/${iid}/results/${t.attempt.id}`} className="btn-secondary">Score {t.attempt.score}</Link>
          ) : (
            <Link href={`/learn/${iid}/tests/${t.id}`} className="btn">{t.attempt ? "Resume" : "Start"}</Link>
          )}
        </div>
      ))}
    </div>
  );
}
