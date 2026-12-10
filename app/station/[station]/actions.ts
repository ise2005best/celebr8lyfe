"use server";

import { z } from "zod";
import { attempt } from "@/lib/errors";
import { requireStaff } from "@/lib/session";
import { rpc } from "@/lib/supabase/server";

// Bar and kitchen actions. The database also checks the station: bar staff can't touch kitchen lines and back.

const schema = z.object({
  station: z.enum(["bar", "kitchen"]),
  lineIds: z.array(z.uuid()).min(1).max(60),
  status: z.enum(["preparing", "ready", "collected"]),
});

/** B-03: Start (preparing), Ready (alerts the waiter) and Collected (kiosk guest picked up at the bar). */
export async function setLines(input: z.input<typeof schema>) {
  return attempt(async () => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw Object.assign(new Error("invalid_input"), { code: "invalid_input" });
    const me = await requireStaff([parsed.data.station, "manager"], parsed.data.station);
    return rpc<number>("set_line_status", { p_staff_id: me.staffId, p_line_ids: parsed.data.lineIds, p_status: parsed.data.status });
  });
}
