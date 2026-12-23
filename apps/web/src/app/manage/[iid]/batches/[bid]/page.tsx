import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageStaff } from "@/lib/page-auth";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";
import { ActionButton } from "@/components/ActionButton";
import { ScheduleClassForm } from "./ScheduleClassForm";

export default async function BatchPage({ params }: { params: Promise<{ iid: string; bid: string }> }) {
  const { iid, bid } = await params;
  await pageStaff(iid);
  const batch = await db.batch.findFirst({
    where: { id: bid, instituteId: iid },
    include: {
      members: { include: { user: true } },
      liveClasses: { orderBy: { startsAt: "desc" }, include: { _count: { select: { attendance: true } } } },
    },
  });
  if (!batch) notFound();
  const now = Date.now();
  return (
    <>
      <PageHeader
        title={batch.name}
        action={<ActionButton method="DELETE" path={`/batches/${bid}`} confirm="Delete this batch and its classes?" className="btn-danger">Delete batch</ActionButton>}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Live classes</h2>
          <ScheduleClassForm batchId={bid} />
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {batch.liveClasses.map((c) => {
              const ended = c.startsAt.getTime() + c.durationMin * 60_000 < now;
              return (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <div className="font-medium">{c.title}</div>
                    <div className="text-slate-500">
                      {fmtDateTime(c.startsAt)} · {c.durationMin} min · {c._count.attendance}/{batch.members.length} attended
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {!ended && <a href={c.meetingUrl} target="_blank" rel="noreferrer" className="btn px-3 py-1.5">Start</a>}
                    <ActionButton method="DELETE" path={`/live-classes/${c.id}`} confirm="Cancel this class?" className="btn-danger">Delete</ActionButton>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Students ({batch.members.length})</h2>
          <Form method="POST" path={`/batches/${bid}/members`} submitLabel="Add" layout="inline" fields={[{ name: "phone", label: "Mobile number", type: "tel", required: true }]} />
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {batch.members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between py-2">
                <span>{m.user.name ?? "(not signed up yet)"} <span className="text-slate-400">· {m.user.phone}</span></span>
                <ActionButton method="DELETE" path={`/batches/${bid}/members/${m.userId}`} className="btn-danger">Remove</ActionButton>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
