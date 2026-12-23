import { pageMember } from "@/lib/page-auth";
import { listLiveClasses } from "@/lib/services/learning";
import { fmtDateTime } from "@/lib/format";
import { Empty } from "@/components/Shell";
import { JoinButton } from "./JoinButton";

export default async function LivePage({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { user } = await pageMember(iid);
  const classes = await listLiveClasses(user, iid);
  if (!classes.length) return <Empty>No live classes scheduled for your batches.</Empty>;
  return (
    <div className="space-y-3">
      {classes.map((c) => (
        <div key={c.id} className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-medium">
              {c.title}
              {c.status === "LIVE" && <span className="badge bg-red-100 text-red-700">● Live</span>}
            </div>
            <div className="text-sm text-slate-500">{c.batchName} · {fmtDateTime(c.startsAt)} · {c.durationMin} min</div>
          </div>
          {c.status === "LIVE" ? <JoinButton id={c.id} /> : <span className="text-sm text-slate-400">{c.status === "ENDED" ? "Ended" : "Upcoming"}</span>}
        </div>
      ))}
    </div>
  );
}
