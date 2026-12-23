import { randomBytes, randomInt } from "node:crypto";
import type { MemberRole, User } from "@prisma/client";
import type { MeResponse } from "@lms/shared";
import { db } from "../db";
import { badRequest, notFound } from "../errors";
import { normalizePhone } from "../phone";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export function makeJoinCode(len = 6) {
  return Array.from({ length: len }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "institute"
  );
}

export function jitsiUrl(slug: string) {
  return `https://meet.jit.si/${slug}-${randomBytes(6).toString("hex")}`;
}

export async function createInstitute(owner: User, name: string) {
  const base = slugify(name);
  for (let i = 0; i < 5; i++) {
    const slug = i === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
    if (await db.institute.findUnique({ where: { slug } })) continue;
    return db.institute.create({
      data: {
        name,
        slug,
        joinCode: makeJoinCode(),
        members: { create: { userId: owner.id, role: "OWNER" } },
      },
    });
  }
  throw badRequest("Could not create a unique link for this name. Try a different name.");
}

export async function joinByCode(user: User, code: string) {
  const institute = await db.institute.findUnique({ where: { joinCode: code.trim().toUpperCase() } });
  if (!institute) throw notFound("No institute found with that code");
  await db.membership.upsert({
    where: { userId_instituteId: { userId: user.id, instituteId: institute.id } },
    create: { userId: user.id, instituteId: institute.id, role: "STUDENT" },
    update: {},
  });
  return institute;
}

/** Adds someone by phone number, creating a placeholder account they claim when they first log in. */
export async function addMemberByPhone(instituteId: string, rawPhone: string, role: MemberRole, name?: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw badRequest("Enter a valid 10-digit mobile number");
  const user = await db.user.upsert({
    where: { phone },
    create: { phone, name: name || null },
    update: {},
  });
  const existing = await db.membership.findUnique({ where: { userId_instituteId: { userId: user.id, instituteId } } });
  // Never downgrade an owner by accident.
  if (existing?.role === "OWNER") return existing;
  return db.membership.upsert({
    where: { userId_instituteId: { userId: user.id, instituteId } },
    create: { userId: user.id, instituteId, role },
    update: { role },
  });
}

export async function getMe(user: User): Promise<MeResponse> {
  const memberships = await db.membership.findMany({
    where: { userId: user.id },
    include: { institute: true },
    orderBy: { createdAt: "asc" },
  });
  return {
    user: { id: user.id, phone: user.phone, name: user.name, isSuperAdmin: user.isSuperAdmin },
    memberships: memberships.map((m) => ({
      instituteId: m.instituteId,
      instituteName: m.institute.name,
      instituteSlug: m.institute.slug,
      brandColor: m.institute.brandColor,
      role: m.role,
    })),
  };
}
