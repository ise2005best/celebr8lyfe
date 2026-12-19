"use server";

import { attempt } from "@/lib/errors";
import { toE164 } from "@/lib/phone";
import { db } from "@/lib/supabase/server";

export type MemberView = { name: string; level: string; points: number; nextLevel: { name: string; points: number } | null };

const LADDER = [
  { name: "Classic", points: 0 },
  { name: "Gold", points: 2000 },
  { name: "Black", points: 8000 },
];

/** M1: sample members only (membership is dummy until real points start at launch, M2). Returns first name, level and points. */
export async function lookupMember(phone: string) {
  return attempt<MemberView | null>(async () => {
    const e164 = toE164(phone);
    if (!e164) return null;
    const { data } = await db()
      .from("guests")
      .select("name, members(level, points_balance, is_sample)")
      .eq("phone", e164)
      .maybeSingle();
    const member = (data?.members as unknown as { level: string; points_balance: number; is_sample: boolean } | null) ?? null;
    if (!data || !member || !member.is_sample) return null;
    const next = LADDER.find((l) => l.points > member.points_balance) ?? null;
    return { name: data.name as string, level: member.level, points: member.points_balance, nextLevel: next };
  });
}
