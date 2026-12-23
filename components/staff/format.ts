import type { LineStatus } from "@/lib/types";

const clock = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

/** "9:41 pm", in Lagos time. */
export const timeOf = (iso: string) => clock.format(new Date(iso));

const clock24 = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });
/** "22:30", in Lagos time: booked times, as the v2 Figma writes them. */
export const hhmm = (iso: string) => clock24.format(new Date(iso));

/** "Just now", "4 min", "1 h 05 min". Empty until the clock has ticked on the device (now = 0). */
export function since(iso: string, now: number): string {
  if (!now) return "";
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`;
}

/** "04:12" timer for station tickets. */
export function timer(iso: string, now: number): string {
  if (!now) return "";
  const secs = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  const m = Math.floor(secs / 60);
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}

export const LINE_LABEL: Record<LineStatus, string> = {
  sent: "Sent",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  collected: "Collected",
  removed: "Removed",
  voided: "Voided",
};

// v2 pill colours (22 Dec): gold while it's being made, green when ready, warm grey otherwise.
export const LINE_TONE: Record<LineStatus, string> = {
  sent: "bg-[#1f1d19] text-[#b4aea2]",
  preparing: "bg-[#252013] text-gold",
  ready: "bg-[#12291c] text-[#7fd3a0]",
  served: "bg-[#1f1d19] text-[#b4aea2]",
  collected: "bg-[#1f1d19] text-[#b4aea2]",
  removed: "bg-[#1f1d19] text-subtle line-through",
  voided: "bg-[#1f1d19] text-subtle line-through",
};
