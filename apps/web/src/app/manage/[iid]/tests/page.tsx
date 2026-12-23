import Link from "next/link";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { Empty, PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";

export default async function Tests({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  await pageStaff(iid);
  const [tests, courses, batches] = await Promise.all([
    db.test.findMany({
      where: { instituteId: iid },
      orderBy: { createdAt: "desc" },
      include: { course: true, batch: true, _count: { select: { questions: true, attempts: true } } },
    }),
    db.course.findMany({ where: { instituteId: iid }, select: { id: true, title: true } }),
    db.batch.findMany({ where: { instituteId: iid }, select: { id: true, name: true } }),
  ]);
  return (
    <>
      <PageHeader title="Tests" />
      <div className="card mb-6">
        <Form
          method="POST"
          path={`/institutes/${iid}/tests`}
          submitLabel="Create test"
          nullIfEmpty={["courseId", "batchId"]}
          fields={[
            { name: "title", label: "Test name", required: true },
            { name: "durationMin", label: "Duration (minutes)", type: "number", required: true, defaultValue: 30, min: 1 },
            { name: "marksPerQuestion", label: "Marks per correct answer", type: "number", defaultValue: 4, min: 1 },
            { name: "negativeMarks", label: "Marks deducted per wrong answer", type: "number", defaultValue: 1, min: 0 },
            { name: "courseId", label: "Only for students of course", type: "select", options: [{ value: "", label: "Any course" }, ...courses.map((c) => ({ value: c.id, label: c.title }))] },
            { name: "batchId", label: "Only for batch", type: "select", options: [{ value: "", label: "Any batch" }, ...batches.map((b) => ({ value: b.id, label: b.name }))] },
          ]}
        />
      </div>
      {tests.length ? (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Test</th><th>For</th><th>Questions</th><th>Attempts</th><th>Status</th></tr></thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.id}>
                  <td><Link className="font-medium text-indigo-600" href={`/manage/${iid}/tests/${t.id}`}>{t.title}</Link></td>
                  <td className="text-slate-500">{[t.course?.title, t.batch?.name].filter(Boolean).join(" · ") || "All students"}</td>
                  <td>{t._count.questions}</td>
                  <td>{t._count.attempts}</td>
                  <td>{t.published ? <span className="badge bg-green-100 text-green-700">Live</span> : <span className="badge bg-slate-100 text-slate-600">Draft</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No tests yet.</Empty>
      )}
    </>
  );
}
