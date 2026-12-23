"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

/** A button that calls the API, then refreshes the page. */
export function ActionButton({
  method,
  path,
  body,
  confirm,
  className = "btn-secondary",
  children,
}: {
  method: string;
  path: string;
  body?: unknown;
  confirm?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setBusy(true);
        try {
          await api(method, path, body);
          router.refresh();
        } catch (e) {
          alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
    </button>
  );
}
