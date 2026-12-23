import { PayHandoff } from "./PayHandoff";

/** Checkout page opened by the mobile app in the system browser. */
export default async function PayPage({ params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm text-center">
        <PayHandoff paymentId={pid} />
      </div>
    </main>
  );
}
