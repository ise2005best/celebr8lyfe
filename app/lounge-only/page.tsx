import type { Metadata } from "next";
import { Welcome } from "@/components/lounge";

export const metadata: Metadata = { title: { absolute: "No. 8 Reserve" }, robots: { index: false } };

/** What a device that isn't the lounge's own sees at /kiosk, /waiter or /station (proxy.ts rewrites to here). */
export default function LoungeOnlyPage() {
  return <Welcome />;
}
