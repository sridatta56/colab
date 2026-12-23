"use client";

import { useRouter } from "next/navigation";
import { PayButton } from "@/components/Checkout";

export function RefreshingPayButton(props: { startPath: string; label: string; name: string }) {
  const router = useRouter();
  return <PayButton {...props} onPaid={() => router.refresh()} />;
}
