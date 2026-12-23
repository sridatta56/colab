"use client";

import { api } from "@/components/api";

export function JoinButton({ id }: { id: string }) {
  return (
    <button
      className="btn"
      onClick={async () => {
        // Open the tab synchronously so pop-up blockers allow it, then point it at the meeting.
        const tab = window.open("about:blank", "_blank");
        try {
          const { meetingUrl } = await api<{ meetingUrl: string }>("POST", `/live-classes/${id}/join`);
          if (tab) tab.location.href = meetingUrl;
          else window.location.href = meetingUrl;
        } catch (e) {
          tab?.close();
          alert((e as Error).message);
        }
      }}
    >
      Join class
    </button>
  );
}
