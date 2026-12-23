"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AttemptStateDTO } from "@lms/shared";
import { api } from "@/components/api";

type StartResponse = AttemptStateDTO | { submitted: true; attemptId: string };

export function TestRunner({ instituteId, testId }: { instituteId: string; testId: string }) {
  const router = useRouter();
  const [state, setState] = useState<AttemptStateDTO | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [current, setCurrent] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [started, setStarted] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const resultUrl = (id: string) => `/learn/${instituteId}/results/${id}`;

  const submit = useCallback(
    async (attemptId: string) => {
      setSubmitting(true);
      try {
        await api("POST", `/attempts/${attemptId}/submit`, { answers: answersRef.current });
        router.replace(resultUrl(attemptId));
      } catch (e) {
        setError((e as Error).message);
        setSubmitting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router],
  );

  async function start() {
    setStarted(true);
    try {
      const r = await api<StartResponse>("POST", `/tests/${testId}/start`);
      if ("submitted" in r) return router.replace(resultUrl(r.attemptId));
      setState(r);
      setAnswers(r.answers ?? {});
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Countdown, auto-submit at zero.
  useEffect(() => {
    if (!state) return;
    const tick = () => {
      const ms = new Date(state.endsAt).getTime() - Date.now();
      setLeft(Math.max(0, Math.floor(ms / 1000)));
      if (ms <= 0) submit(state.attemptId);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [state, submit]);

  // Autosave every 15 seconds so a dropped connection doesn't lose answers.
  useEffect(() => {
    if (!state) return;
    const t = setInterval(() => api("PUT", `/attempts/${state.attemptId}`, { answers: answersRef.current }).catch(() => {}), 15_000);
    return () => clearInterval(t);
  }, [state]);

  if (!started) {
    return (
      <div className="card mx-auto max-w-lg text-center">
        <h1 className="text-xl font-semibold">Ready to start?</h1>
        <p className="mt-2 text-sm text-slate-600">The timer starts as soon as you begin and keeps running if you close the page. You get one attempt.</p>
        <button className="btn mt-4" onClick={start}>Start test</button>
      </div>
    );
  }
  if (error && !state) return <p className="text-red-600">{error}</p>;
  if (!state || left === null) return <p className="text-slate-500">Loading…</p>;

  const q = state.questions[current];
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const answered = Object.keys(answers).length;

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <div className="lg:col-span-3">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="font-semibold">{state.testTitle}</h1>
          <span className={`rounded-lg px-3 py-1 font-mono text-lg ${left < 60 ? "bg-red-100 text-red-700" : "bg-slate-100"}`}>{mm}:{ss}</span>
        </div>
        {q && (
          <div className="card">
            <p className="text-sm text-slate-500">Question {current + 1} of {state.questions.length}</p>
            <p className="mt-2 text-lg whitespace-pre-wrap">{q.text}</p>
            <div className="mt-4 space-y-2">
              {q.options.map((o, i) => (
                <label key={i} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${answers[q.id] === i ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
                  <input type="radio" name={q.id} checked={answers[q.id] === i} onChange={() => setAnswers({ ...answers, [q.id]: i })} />
                  <span><b>{String.fromCharCode(65 + i)}.</b> {o}</span>
                </label>
              ))}
            </div>
            <div className="mt-4 flex justify-between">
              <button className="btn-secondary" disabled={current === 0} onClick={() => setCurrent(current - 1)}>Previous</button>
              <div className="flex gap-2">
                {answers[q.id] !== undefined && (
                  <button className="btn-secondary" onClick={() => { const { [q.id]: _, ...rest } = answers; setAnswers(rest); }}>Clear</button>
                )}
                <button className="btn-secondary" disabled={current === state.questions.length - 1} onClick={() => setCurrent(current + 1)}>Next</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <aside className="card h-fit">
        <p className="text-sm text-slate-500">{answered} of {state.questions.length} answered</p>
        <div className="mt-3 grid grid-cols-6 gap-2">
          {state.questions.map((qq, i) => (
            <button key={qq.id} onClick={() => setCurrent(i)} className={`h-8 rounded text-sm ${i === current ? "ring-2 ring-indigo-500" : ""} ${answers[qq.id] !== undefined ? "bg-green-500 text-white" : "bg-slate-100"}`}>{i + 1}</button>
          ))}
        </div>
        <button
          className="btn mt-4 w-full"
          disabled={submitting}
          onClick={() => {
            const unanswered = state.questions.length - answered;
            if (window.confirm(unanswered ? `${unanswered} question(s) unanswered. Submit anyway?` : "Submit your test?")) submit(state.attemptId);
          }}
        >
          {submitting ? "Submitting…" : "Submit test"}
        </button>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </aside>
    </div>
  );
}
