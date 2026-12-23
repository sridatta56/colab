/**
 * Demo data for local development.
 *   Super-admin: SUPER_ADMIN_PHONE (default 9999999999)
 *   Institute owner: 9000000001   Student: 9000000002
 * Log in with any of these numbers; in development the OTP is shown on screen.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  await db.platformSettings.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} });
  const adminPhone = process.env.SUPER_ADMIN_PHONE || "9999999999";
  await db.user.upsert({ where: { phone: adminPhone }, create: { phone: adminPhone, name: "Platform Admin", isSuperAdmin: true }, update: { isSuperAdmin: true } });
  const owner = await db.user.upsert({ where: { phone: "9000000001" }, create: { phone: "9000000001", name: "Anil Sharma" }, update: {} });
  const student = await db.user.upsert({ where: { phone: "9000000002" }, create: { phone: "9000000002", name: "Priya Verma" }, update: {} });

  if (await db.institute.findUnique({ where: { slug: "sharma-classes" } })) {
    console.log("Demo data already present");
    return;
  }

  const paidUntil = new Date();
  paidUntil.setMonth(paidUntil.getMonth() + 1);
  const institute = await db.institute.create({
    data: {
      name: "Sharma Classes",
      slug: "sharma-classes",
      joinCode: "DEMO42",
      tagline: "JEE & NEET coaching since 2010",
      brandColor: "#0f766e",
      subscriptionPaidUntil: paidUntil,
      members: { create: [{ userId: owner.id, role: "OWNER" }, { userId: student.id, role: "STUDENT" }] },
    },
  });

  const course = await db.course.create({
    data: {
      instituteId: institute.id,
      title: "JEE Physics: Mechanics",
      description: "Complete mechanics for JEE Main & Advanced: kinematics, laws of motion, work-energy and rotation.",
      pricePaise: 499_900,
      published: true,
      modules: {
        create: [
          {
            title: "Kinematics",
            position: 0,
            lessons: {
              create: [
                { title: "Introduction to motion", type: "VIDEO", url: "https://www.youtube.com/watch?v=ZM8ECpBuQYE", durationSec: 600, isPreview: true, position: 0 },
                { title: "Equations of motion: notes", type: "TEXT", content: "v = u + at\ns = ut + ½at²\nv² = u² + 2as", position: 1 },
              ],
            },
          },
          {
            title: "Laws of motion",
            position: 1,
            lessons: { create: [{ title: "Newton's laws", type: "VIDEO", url: "https://www.youtube.com/watch?v=kKKM8Y-u7ds", durationSec: 900, position: 0 }] },
          },
        ],
      },
    },
  });
  await db.course.create({
    data: { instituteId: institute.id, title: "Free: Maths formula sheet", pricePaise: 0, published: true, description: "All formulas on one page." },
  });

  const batch = await db.batch.create({
    data: { instituteId: institute.id, name: "JEE 2027 Morning", courseId: course.id, members: { create: { userId: student.id } } },
  });
  const inOneHour = new Date(Date.now() + 60 * 60_000);
  await db.liveClass.create({
    data: { batchId: batch.id, title: "Doubt clearing: Kinematics", startsAt: inOneHour, durationMin: 60, meetingUrl: "https://meet.jit.si/sharma-classes-demo" },
  });

  await db.test.create({
    data: {
      instituteId: institute.id,
      title: "Kinematics quiz",
      durationMin: 10,
      published: true,
      questions: {
        create: [
          { text: "A body starts from rest with acceleration 2 m/s². Its velocity after 5 s is:", options: ["5 m/s", "10 m/s", "20 m/s", "2.5 m/s"], correctIndex: 1, explanation: "v = u + at = 0 + 2×5 = 10 m/s", position: 0 },
          { text: "The SI unit of acceleration is:", options: ["m/s", "m/s²", "m²/s", "N"], correctIndex: 1, position: 1 },
          { text: "Area under a velocity–time graph gives:", options: ["Acceleration", "Displacement", "Force", "Jerk"], correctIndex: 1, position: 2 },
        ],
      },
    },
  });
  await db.coupon.create({ data: { instituteId: institute.id, code: "WELCOME10", type: "PERCENT", value: 1000 } });
  console.log("Seeded demo data. Join code: DEMO42");
}

main().finally(() => db.$disconnect());
