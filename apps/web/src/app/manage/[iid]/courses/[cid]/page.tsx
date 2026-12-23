import { notFound } from "next/navigation";
import { computeCheckout } from "@lms/shared";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { getSettings, ratesOf } from "@/lib/settings";
import { fmtDuration, formatINR } from "@/lib/format";
import { PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";
import { ActionButton } from "@/components/ActionButton";
import { LessonForm } from "./LessonForm";

export default async function CourseEditor({ params }: { params: Promise<{ iid: string; cid: string }> }) {
  const { iid, cid } = await params;
  const { institute } = await pageStaff(iid);
  const course = await db.course.findFirst({
    where: { id: cid, instituteId: iid },
    include: {
      modules: { orderBy: { position: "asc" }, include: { lessons: { orderBy: { position: "asc" } } } },
      enrollments: { include: { user: true }, orderBy: { createdAt: "desc" }, take: 100 },
    },
  });
  if (!course) notFound();
  const fees = computeCheckout(course.pricePaise, institute.commissionMode, ratesOf(await getSettings()));

  return (
    <>
      <PageHeader
        title={course.title}
        subtitle={course.published ? "Published: visible to students" : "Draft: only staff can see it"}
        action={
          <div className="flex gap-2">
            <ActionButton method="PATCH" path={`/courses/${cid}`} body={{ published: !course.published }} className={course.published ? "btn-secondary" : "btn"}>
              {course.published ? "Unpublish" : "Publish"}
            </ActionButton>
            <ActionButton method="DELETE" path={`/courses/${cid}`} confirm="Delete this course and all its lessons?" className="btn-danger">Delete</ActionButton>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="mb-4 font-semibold">Syllabus</h2>
            <div className="space-y-4">
              {course.modules.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2">
                    <span className="font-medium">{m.title}</span>
                    <ActionButton method="DELETE" path={`/modules/${m.id}`} confirm="Delete this module and its lessons?" className="btn-danger">Delete</ActionButton>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {m.lessons.map((l) => (
                      <li key={l.id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span>
                          <span className="badge mr-2 bg-slate-100 text-slate-600">{l.type}</span>
                          {l.title}
                          {l.durationSec ? <span className="text-slate-400"> · {fmtDuration(l.durationSec)}</span> : null}
                          {l.isPreview && <span className="badge ml-2 bg-sky-100 text-sky-700">Free preview</span>}
                        </span>
                        <ActionButton method="DELETE" path={`/lessons/${l.id}`} confirm="Delete this lesson?" className="btn-danger">Remove</ActionButton>
                      </li>
                    ))}
                  </ul>
                  <div className="border-t border-slate-100 p-3">
                    <LessonForm moduleId={m.id} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <Form method="POST" path={`/courses/${cid}/modules`} submitLabel="Add module" layout="inline" fields={[{ name: "title", label: "New module / chapter", required: true, placeholder: "e.g. Chapter 1: Kinematics" }]} />
            </div>
          </section>

          <section className="card">
            <h2 className="mb-3 font-semibold">Enrolled students ({course.enrollments.length})</h2>
            <Form method="POST" path={`/courses/${cid}/enroll`} submitLabel="Enrol for free" layout="inline" fields={[{ name: "phone", label: "Add a student by mobile number", type: "tel", required: true, placeholder: "10-digit mobile" }]} />
            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {course.enrollments.map((e) => (
                <li key={e.id} className="flex justify-between py-2">
                  <span>{e.user.name ?? "(not signed up yet)"} <span className="text-slate-400">· {e.user.phone}</span></span>
                  <span className="text-slate-500">{e.source.toLowerCase()}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card">
            <h2 className="mb-4 font-semibold">Details</h2>
            <Form
              method="PATCH"
              path={`/courses/${cid}`}
              submitLabel="Save"
              resetOnSuccess={false}
              fields={[
                { name: "title", label: "Title", required: true, defaultValue: course.title },
                { name: "description", label: "Description", type: "textarea", defaultValue: course.description },
                { name: "pricePaise", label: "Price (₹)", type: "rupees", defaultValue: String(course.pricePaise / 100) },
                { name: "thumbnailUrl", label: "Thumbnail image URL", type: "url", defaultValue: course.thumbnailUrl ?? "" },
              ]}
            />
          </section>
          {course.pricePaise > 0 && (
            <section className="card text-sm">
              <h2 className="mb-2 font-semibold">Per sale</h2>
              <dl className="space-y-1">
                <div className="flex justify-between"><dt>Student pays</dt><dd className="font-medium">{formatINR(fees.studentPaysPaise)}</dd></div>
                <div className="flex justify-between text-slate-500"><dt>Platform commission</dt><dd>{formatINR(fees.commissionPaise)}</dd></div>
                <div className="flex justify-between text-slate-500"><dt>GST on commission</dt><dd>{formatINR(fees.commissionGstPaise)}</dd></div>
                <div className="flex justify-between border-t border-slate-100 pt-1"><dt>You receive</dt><dd className="font-semibold text-green-700">{formatINR(fees.institutePayoutPaise)}</dd></div>
              </dl>
              <p className="mt-2 text-xs text-slate-500">
                {institute.commissionMode === "ADD_TO_STUDENT" ? "Commission is added to the student's price." : "Commission is deducted from your payout."} Change this in Settings.
              </p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
