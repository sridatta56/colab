import { pageMember } from "@/lib/page-auth";
import { TestRunner } from "./TestRunner";

export default async function TakeTest({ params }: { params: Promise<{ iid: string; tid: string }> }) {
  const { iid, tid } = await params;
  await pageMember(iid);
  return <TestRunner instituteId={iid} testId={tid} />;
}
