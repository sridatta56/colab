import { computeCheckout, formatINR } from "@lms/shared";
import { pageOwner } from "@/lib/page-auth";
import { getSettings, ratesOf } from "@/lib/settings";
import { PageHeader } from "@/components/Shell";
import { Form } from "@/components/Form";

export default async function Settings({ params }: { params: Promise<{ iid: string }> }) {
  const { iid } = await params;
  const { institute } = await pageOwner(iid);
  const rates = ratesOf(await getSettings());
  const example = 1_000_000;
  const deduct = computeCheckout(example, "DEDUCT_FROM_INSTITUTE", rates);
  const add = computeCheckout(example, "ADD_TO_STUDENT", rates);
  const pct = `${rates.commissionBps / 100}% + ${rates.gstBps / 100}% GST`;
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-1 font-semibold">Platform commission ({pct})</h2>
          <p className="mb-4 text-sm text-slate-500">Choose who pays the platform commission on each course sale.</p>
          <Form
            method="PATCH"
            path={`/institutes/${iid}`}
            submitLabel="Save"
            resetOnSuccess={false}
            fields={[
              {
                name: "commissionMode",
                label: "Commission is…",
                type: "select",
                defaultValue: institute.commissionMode,
                options: [
                  { value: "DEDUCT_FROM_INSTITUTE", label: `Deducted from my payout. ₹10,000 course: student pays ${formatINR(deduct.studentPaysPaise)}, I get ${formatINR(deduct.institutePayoutPaise)}` },
                  { value: "ADD_TO_STUDENT", label: `Added to the student's price. ₹10,000 course: student pays ${formatINR(add.studentPaysPaise)}, I get ${formatINR(add.institutePayoutPaise)}` },
                ],
              },
            ]}
          />
        </section>
        <section className="card">
          <h2 className="mb-4 font-semibold">Payouts</h2>
          <p className="mb-4 text-sm">
            Payout account:{" "}
            {institute.razorpayAccountId ? (
              <span className="font-mono">{institute.razorpayAccountId}</span>
            ) : (
              <span className="text-amber-700">Not linked yet. Contact the platform team with your bank details to start selling paid courses.</span>
            )}
          </p>
          <Form
            method="PATCH"
            path={`/institutes/${iid}`}
            submitLabel="Save"
            resetOnSuccess={false}
            fields={[{ name: "gstin", label: "Your GSTIN (optional)", defaultValue: institute.gstin ?? "" }]}
          />
        </section>
        <section className="card lg:col-span-2">
          <h2 className="mb-4 font-semibold">Branding</h2>
          <Form
            method="PATCH"
            path={`/institutes/${iid}`}
            submitLabel="Save"
            resetOnSuccess={false}
            nullIfEmpty={["tagline"]}
            fields={[
              { name: "name", label: "Institute name", required: true, defaultValue: institute.name },
              { name: "tagline", label: "Tagline", defaultValue: institute.tagline ?? "" },
              { name: "logoUrl", label: "Logo URL", type: "url", defaultValue: institute.logoUrl ?? "" },
              { name: "brandColor", label: "Brand colour (hex)", defaultValue: institute.brandColor, placeholder: "#4f46e5" },
            ]}
          />
          <p className="mt-4 text-sm text-slate-500">
            Public page: <a className="text-indigo-600" href={`/i/${institute.slug}`}>/i/{institute.slug}</a> · Join code: <span className="font-mono font-semibold">{institute.joinCode}</span>
          </p>
        </section>
      </div>
    </>
  );
}
