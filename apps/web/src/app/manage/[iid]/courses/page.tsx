import Link from "next/link";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { formatINR } from "@/lib/format";
import { Empty, PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";

export default async function Courses({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  await pageStaff(iid);
  const courses = await db.course.findMany({
    where: { instituteId: iid },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { enrollments: true } } },
  });
  return (
    <>
      <PageHeader title="Courses" />
      <div className="card mb-6">
        <Form
          method="POST"
          path={`/institutes/${iid}/courses`}
          submitLabel="Add course"
          layout="inline"
          fields={[
            { name: "title", label: "Course title", required: true, placeholder: "e.g. JEE Physics 2027" },
            { name: "pricePaise", label: "Price (₹)", type: "rupees", placeholder: "0 for free" },
          ]}
        />
      </div>
      {courses.length ? (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Course</th><th>Price</th><th>Students</th><th>Status</th></tr></thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.id}>
                  <td><Link className="font-medium text-indigo-600" href={`/manage/${iid}/courses/${c.id}`}>{c.title}</Link></td>
                  <td>{c.pricePaise ? formatINR(c.pricePaise) : "Free"}</td>
                  <td>{c._count.enrollments}</td>
                  <td>{c.published ? <span className="badge bg-green-100 text-green-700">Published</span> : <span className="badge bg-slate-100 text-slate-600">Draft</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No courses yet. Add your first course above.</Empty>
      )}
    </>
  );
}
