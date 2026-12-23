import Link from "next/link";
import { redirect } from "next/navigation";
import { computeMonthlyFee, formatINR } from "@lms/shared";
import { getCurrentUser } from "@/lib/auth";
import { getSettings, ratesOf } from "@/lib/settings";

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const s = await getSettings();
  const monthly = computeMonthlyFee(ratesOf(s));
  const name = process.env.PLATFORM_NAME ?? "EduPlatform";
  const features = [
    ["Courses & recorded lessons", "Upload videos, PDFs and notes. Students track progress lesson by lesson."],
    ["Live classes", "Schedule classes for each batch. One-tap join with automatic attendance."],
    ["Online tests", "Timed MCQ tests with negative marking, instant results and leaderboards."],
    ["Payments built in", "Sell courses with UPI, cards and netbanking via Razorpay. Payouts go straight to your bank."],
    ["Your own brand", "Your institute name, colours and a join code for your students."],
    ["Student mobile app", "Students learn on Android and iOS with the same login."],
  ];
  return (
    <main>
      <section className="mx-auto max-w-5xl px-4 py-20 text-center">
        <p className="text-sm font-semibold tracking-wide text-indigo-600 uppercase">{name}</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-5xl">Take your coaching institute online</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
          Courses, live classes, tests and fee collection in one place, for you and your students.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/login" className="btn px-6 py-3 text-base">Get started</Link>
          <Link href="/login" className="btn-secondary px-6 py-3 text-base">I'm a student</Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-16 md:grid-cols-3">
        {features.map(([t, d]) => (
          <div key={t} className="card">
            <h3 className="font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-3xl px-4 pb-24">
        <div className="card text-center">
          <h2 className="text-xl font-semibold">Simple pricing</h2>
          <p className="mt-2 text-slate-600">
            {formatINR(monthly.feePaise)}/month + GST ({formatINR(monthly.totalPaise)}) platform fee, plus{" "}
            {s.commissionBps / 100}% commission + GST on course sales.
          </p>
          <p className="mt-1 text-sm text-slate-500">You choose whether the commission comes out of your payout or is added to the student's price.</p>
        </div>
      </section>
    </main>
  );
}
