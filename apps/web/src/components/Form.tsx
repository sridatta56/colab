"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { api } from "./api";

export type Field =
  | { name: string; label: string; type?: "text" | "tel" | "url" | "email" | "datetime-local" | "date"; placeholder?: string; required?: boolean; defaultValue?: string; help?: string }
  | { name: string; label: string; type: "number" | "rupees"; placeholder?: string; required?: boolean; defaultValue?: string | number; help?: string; min?: number }
  | { name: string; label: string; type: "textarea"; placeholder?: string; required?: boolean; defaultValue?: string; help?: string; rows?: number }
  | { name: string; label: string; type: "select"; options: { value: string; label: string }[]; defaultValue?: string; help?: string; required?: boolean }
  | { name: string; label: string; type: "checkbox"; defaultValue?: boolean; help?: string };

/**
 * Generic API form. `transform` turns the raw string values into the request body.
 * Rupee fields are converted to paise automatically.
 */
export function Form({
  method,
  path,
  fields,
  submitLabel,
  transform,
  onDone,
  resetOnSuccess = true,
  layout = "stack",
  nullIfEmpty = [],
}: {
  method: string;
  path: string;
  fields: Field[];
  submitLabel: string;
  transform?: (values: Record<string, unknown>) => unknown;
  onDone?: (result: unknown) => void;
  resetOnSuccess?: boolean;
  layout?: "stack" | "inline";
  /** Field names whose empty value is sent as null (usable from server components, unlike `transform`). */
  nullIfEmpty?: string[];
}) {
  const router = useRouter();
  const uid = useId();
  const idOf = (name: string) => `${uid}-${name}`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const values: Record<string, unknown> = {};
    try {
      for (const f of fields) {
        if (f.type === "checkbox") values[f.name] = fd.get(f.name) === "on";
        else {
          const raw = String(fd.get(f.name) ?? "").trim();
          if (f.type === "number") values[f.name] = raw === "" ? undefined : Number(raw);
          else if (f.type === "rupees") {
            if (raw === "") values[f.name] = undefined;
            else if (!/^\d+(\.\d{1,2})?$/.test(raw.replace(/,/g, ""))) throw new Error(`${f.label}: enter an amount like 1499 or 1499.50`);
            else values[f.name] = Math.round(Number(raw.replace(/,/g, "")) * 100);
          } else values[f.name] = raw;
        }
      }
      for (const n of nullIfEmpty) if (values[n] === "") values[n] = null;
      setBusy(true);
      setError(null);
      setOk(false);
      const result = await api(method, path, transform ? transform(values) : values);
      if (resetOnSuccess) form.reset();
      setOk(true);
      onDone?.(result);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const inline = layout === "inline";
  return (
    <form onSubmit={submit} className={inline ? "flex flex-wrap items-end gap-3" : "space-y-4"}>
      {fields.map((f) => (
        <div key={f.name} className={inline ? "min-w-40 flex-1" : ""}>
          {f.type === "checkbox" ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={f.name} defaultChecked={f.defaultValue} className="h-4 w-4 rounded border-slate-300" />
              {f.label}
            </label>
          ) : (
            <>
              <label className="label" htmlFor={idOf(f.name)}>
                {f.label}
              </label>
              {f.type === "textarea" ? (
                <textarea id={idOf(f.name)} name={f.name} className="input" rows={f.rows ?? 4} placeholder={f.placeholder} required={f.required} defaultValue={f.defaultValue} />
              ) : f.type === "select" ? (
                <select id={idOf(f.name)} name={f.name} className="input" defaultValue={f.defaultValue} required={f.required}>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={idOf(f.name)}
                  name={f.name}
                  className="input"
                  type={f.type === "rupees" ? "text" : f.type === "number" ? "number" : (f.type ?? "text")}
                  inputMode={f.type === "rupees" ? "decimal" : undefined}
                  placeholder={f.placeholder}
                  required={f.required}
                  defaultValue={f.defaultValue as string | undefined}
                  min={"min" in f ? f.min : undefined}
                  step={f.type === "number" ? "any" : undefined}
                />
              )}
            </>
          )}
          {f.help && <p className="mt-1 text-xs text-slate-500">{f.help}</p>}
        </div>
      ))}
      <div className={inline ? "" : "flex items-center gap-3"}>
        <button className="btn" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
        {!inline && ok && !error && <span className="text-sm text-green-600">Saved</span>}
      </div>
      {error && <p className={`text-sm text-red-600 ${inline ? "w-full" : ""}`}>{error}</p>}
    </form>
  );
}
