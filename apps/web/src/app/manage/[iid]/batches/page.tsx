import Link from "next/link";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { Empty, PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";

export default async function Batches({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  await pageStaff(iid);
  const [batches, courses] = await Promise.all([
    db.batch.findMany({
      where: { instituteId: iid },
      orderBy: { createdAt: "desc" },
      include: { course: true, _count: { select: { members: true, liveClasses: true } } },
    }),
    db.course.findMany({ where: { instituteId: iid }, select: { id: true, title: true } }),
  ]);
  return (
    <>
      <PageHeader title="Batches & live classes" subtitle="Group students into batches and schedule live classes for each batch." />
      <div className="card mb-6">
        <Form
          method="POST"
          path={`/institutes/${iid}/batches`}
          submitLabel="Create batch"
          layout="inline"
          nullIfEmpty={["courseId"]}
          fields={[
            { name: "name", label: "Batch name", required: true, placeholder: "e.g. Morning batch 2027" },
            { name: "courseId", label: "Linked course (optional)", type: "select", options: [{ value: "", label: "None" }, ...courses.map((c) => ({ value: c.id, label: c.title }))] },
          ]}
        />
        <p className="mt-2 text-xs text-slate-500">Students enrolled in the linked course are added to the batch automatically.</p>
      </div>
      {batches.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {batches.map((b) => (
            <Link key={b.id} href={`/manage/${iid}/batches/${b.id}`} className="card hover:border-indigo-300">
              <div className="font-medium">{b.name}</div>
              <div className="mt-1 text-sm text-slate-500">
                {b._count.members} students · {b._count.liveClasses} classes{b.course ? ` · ${b.course.title}` : ""}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Empty>No batches yet.</Empty>
      )}
    </>
  );
}
