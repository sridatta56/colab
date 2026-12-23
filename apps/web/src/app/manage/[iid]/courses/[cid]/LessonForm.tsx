"use client";

import { useState } from "react";
import { Form } from "@/components/Form";

export function LessonForm({ moduleId }: { moduleId: string }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"VIDEO" | "PDF" | "TEXT">("VIDEO");
  if (!open) return <button className="text-sm font-medium text-indigo-600" onClick={() => setOpen(true)}>+ Add lesson</button>;
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {(["VIDEO", "PDF", "TEXT"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setType(t)} className={`badge px-3 py-1 ${type === t ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"}`}>{t}</button>
        ))}
      </div>
      <Form
        key={type}
        method="POST"
        path={`/modules/${moduleId}/lessons`}
        submitLabel="Add lesson"
        transform={(v) => ({
          title: v.title,
          type,
          url: v.url || null,
          content: v.content || null,
          durationSec: v.durationMin ? Math.round(Number(v.durationMin) * 60) : null,
          isPreview: v.isPreview,
        })}
        fields={[
          { name: "title", label: "Lesson title", required: true },
          ...(type === "TEXT"
            ? [{ name: "content", label: "Notes", type: "textarea" as const, rows: 6, required: true }]
            : [{ name: "url", label: type === "VIDEO" ? "Video link (YouTube, Vimeo or .mp4)" : "PDF link", type: "url" as const, required: true }]),
          ...(type === "VIDEO" ? [{ name: "durationMin", label: "Duration (minutes)", type: "number" as const, min: 0 }] : []),
          { name: "isPreview", label: "Free preview (visible before purchase)", type: "checkbox" },
        ]}
      />
    </div>
  );
}
