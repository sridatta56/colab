export { formatINR, videoEmbedUrl } from "@lms/shared";

const IST = "Asia/Kolkata";

export function fmtDateTime(d: Date | string) {
  return new Date(d).toLocaleString("en-IN", { timeZone: IST, dateStyle: "medium", timeStyle: "short" });
}
export function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-IN", { timeZone: IST, dateStyle: "medium" });
}
export function fmtDuration(sec: number | null | undefined) {
  if (!sec) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(s).padStart(2, "0")}`;
}
/** "2026-12-14T10:30" in IST, for <input type="datetime-local">, converted to an ISO instant. */
export function istLocalToIso(local: string) {
  return new Date(`${local}:00+05:30`).toISOString();
}
