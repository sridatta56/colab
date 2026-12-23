"use client";

/** Small client-side helper for calling the JSON API with the session cookie. */
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fieldErrors = data?.details?.fieldErrors as Record<string, string[]> | undefined;
    const first = fieldErrors && Object.entries(fieldErrors)[0];
    throw new Error(first ? `${first[0]}: ${first[1][0]}` : data?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}
