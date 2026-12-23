"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";

type Step = "phone" | "otp" | "name";

function safeNext(n: string | null) {
  // Only allow same-site relative paths, never "//evil.com".
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sendOtp = () =>
    run(async () => {
      const r = await api<{ devCode?: string }>("POST", "/auth/otp", { phone });
      setDevCode(r.devCode ?? null);
      setStep("otp");
    });

  return (
    <div>
      <h1 className="text-xl font-semibold">
        {step === "name" ? "What should we call you?" : "Log in or sign up"}
      </h1>
      {step === "phone" && (
        <form className="mt-6 space-y-4" onSubmit={(e) => (e.preventDefault(), sendOtp())}>
          <div>
            <label className="label" htmlFor="phone">Mobile number</label>
            <div className="flex">
              <span className="inline-flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm text-slate-500">+91</span>
              <input id="phone" className="input rounded-l-none" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} required />
            </div>
          </div>
          <button className="btn w-full" disabled={busy || phone.length !== 10}>{busy ? "Sending…" : "Send OTP"}</button>
        </form>
      )}
      {step === "otp" && (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const r = await api<{ needsProfile: boolean }>("POST", "/auth/verify", { phone, code });
              if (r.needsProfile) setStep("name");
              else router.replace(next);
            });
          }}
        >
          <p className="text-sm text-slate-600">
            Enter the 6-digit code sent to +91 {phone}.{" "}
            <button type="button" className="text-indigo-600" onClick={() => setStep("phone")}>Change</button>
          </p>
          {devCode && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Development mode: your code is {devCode}</p>}
          <input className="input text-center text-lg tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
          <button className="btn w-full" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify"}</button>
          <button type="button" className="w-full text-sm text-slate-500" onClick={sendOtp} disabled={busy}>Resend code</button>
        </form>
      )}
      {step === "name" && (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("PATCH", "/me", { name });
              router.replace(next);
            });
          }}
        >
          <input className="input" placeholder="Your full name" value={name} onChange={(e) => setName(e.target.value)} autoFocus required minLength={2} />
          <button className="btn w-full" disabled={busy}>Continue</button>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
