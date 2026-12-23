"use client";

import { ActionButton } from "@/components/ActionButton";

export function MarkComplete({ lessonId, completed }: { lessonId: string; completed: boolean }) {
  return (
    <ActionButton method="POST" path={`/lessons/${lessonId}/progress`} body={{ completed: !completed }} className={completed ? "btn-secondary" : "btn"}>
      {completed ? "✓ Completed" : "Mark as complete"}
    </ActionButton>
  );
}
