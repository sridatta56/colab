import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "./auth";
import { requireMembership, requireOwner, requireStaff } from "./access";
import { HttpError } from "./errors";
import type { MemberRole } from "@prisma/client";

/** For server-rendered pages: the logged-in user, or a redirect to login. */
export async function pageUser(next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
}

export async function pageStaff(instituteId: string) {
  const user = await pageUser(`/manage/${instituteId}`);
  const membership = await orNotFound(requireStaff(user, instituteId));
  return { user, membership, institute: membership.institute };
}

export async function pageOwner(instituteId: string) {
  const user = await pageUser(`/manage/${instituteId}`);
  const membership = await orNotFound(requireOwner(user, instituteId));
  return { user, membership, institute: membership.institute };
}

export async function pageMember(instituteId: string, roles: MemberRole[] = ["STUDENT", "TEACHER", "OWNER"]) {
  const user = await pageUser(`/learn/${instituteId}`);
  const membership = await orNotFound(requireMembership(user, instituteId, roles));
  return { user, membership, institute: membership.institute };
}
