import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";
import { ActionButton } from "@/components/ActionButton";

export default async function People({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { membership } = await pageStaff(iid);
  const isOwner = membership.role === "OWNER";
  const members = await db.membership.findMany({
    where: { instituteId: iid },
    include: { user: { include: { _count: { select: { enrollments: { where: { course: { instituteId: iid } } } } } } } },
    orderBy: [{ role: "asc" }, { createdAt: "desc" }],
  });
  return (
    <>
      <PageHeader title="People" subtitle={`${members.filter((m) => m.role === "STUDENT").length} students`} />
      <div className="card mb-6">
        <Form
          method="POST"
          path={`/institutes/${iid}/members`}
          submitLabel="Add"
          layout="inline"
          fields={[
            { name: "phone", label: "Mobile number", type: "tel", required: true },
            { name: "name", label: "Name (optional)" },
            { name: "role", label: "Role", type: "select", options: [{ value: "STUDENT", label: "Student" }, ...(isOwner ? [{ value: "TEACHER", label: "Teacher" }] : [])] },
          ]}
        />
        <p className="mt-2 text-xs text-slate-500">They log in with this mobile number using an OTP.</p>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Name</th><th>Mobile</th><th>Role</th><th>Courses</th><th>Joined</th><th /></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.user.name ?? <span className="text-slate-400">Not signed up yet</span>}</td>
                <td>{m.user.phone}</td>
                <td>{m.role.toLowerCase()}</td>
                <td>{m.user._count.enrollments}</td>
                <td>{fmtDate(m.createdAt)}</td>
                <td className="text-right">
                  {m.role !== "OWNER" && (m.role === "STUDENT" || isOwner) && (
                    <ActionButton method="DELETE" path={`/institutes/${iid}/members/${m.userId}`} confirm="Remove this person from the institute?" className="btn-danger">Remove</ActionButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
