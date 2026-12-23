"use client";

import { cloneElement, isValidElement } from "react";
import { useRouter } from "next/navigation";

/** Wraps a <Form> so that after success the user lands in the new institute. */
export function JoinedRedirect({ children, create }: { children: React.ReactNode; create?: boolean }) {
  const router = useRouter();
  if (!isValidElement(children)) return children;
  return cloneElement(children as React.ReactElement<{ onDone?: (r: unknown) => void }>, {
    onDone: (r: unknown) => {
      const res = r as { id?: string; instituteId?: string };
      router.push(create ? `/manage/${res.id}` : `/learn/${res.instituteId}`);
    },
  });
}
