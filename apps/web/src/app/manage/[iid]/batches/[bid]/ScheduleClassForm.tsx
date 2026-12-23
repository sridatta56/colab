"use client";

import { Form } from "@/components/Form";
import { istLocalToIso } from "@/lib/format";

export function ScheduleClassForm({ batchId }: { batchId: string }) {
  return (
    <Form
      method="POST"
      path={`/batches/${batchId}/live-classes`}
      submitLabel="Schedule class"
      transform={(v) => ({
        title: v.title,
        startsAt: istLocalToIso(String(v.startsAt)),
        durationMin: v.durationMin ?? 60,
        meetingUrl: v.meetingUrl || null,
      })}
      fields={[
        { name: "title", label: "Topic", required: true },
        { name: "startsAt", label: "Starts at (IST)", type: "datetime-local", required: true },
        { name: "durationMin", label: "Duration (minutes)", type: "number", defaultValue: 60, min: 5 },
        { name: "meetingUrl", label: "Meeting link (optional)", type: "url", help: "Paste a Zoom or Google Meet link, or leave empty to create a free Jitsi room." },
      ]}
    />
  );
}
