"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/api";

export function QuestionForm({ testId }: { testId: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const filled = options.map((o) => o.trim());
    const kept = filled.filter(Boolean);
    if (!filled[correct]) return setError("Mark a filled-in option as correct");
    const correctIndex = kept.indexOf(filled[correct]);
    setBusy(true);
    setError(null);
    try {
      await api("POST", `/tests/${testId}/questions`, { text, options: kept, correctIndex, explanation: explanation || null });
      setText("");
      setOptions(["", "", "", ""]);
      setCorrect(0);
      setExplanation("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <textarea className="input" rows={3} placeholder="Question" value={text} onChange={(e) => setText(e.target.value)} required />
      {options.map((o, i) => (
        <label key={i} className="flex items-center gap-2">
          <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} title="Correct answer" />
          <input className="input" placeholder={`Option ${String.fromCharCode(65 + i)}`} value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      ))}
      <p className="text-xs text-slate-500">Select the circle next to the correct option. Leave unused options empty.</p>
      <textarea className="input" rows={2} placeholder="Explanation shown after submission (optional)" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      <button className="btn" disabled={busy}>{busy ? "Adding…" : "Add question"}</button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
