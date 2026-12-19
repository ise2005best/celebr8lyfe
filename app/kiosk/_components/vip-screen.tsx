"use client";

import { Membership } from "@/components/ordering/membership";

export function VipScreen() {
  return (
    <div className="pb-40">
      <div className="px-10 pt-8">
        <h1 className="text-[2.75rem] font-semibold leading-tight tracking-tight">No. 8 Reserve VIP</h1>
        <p className="mt-2 text-xl text-muted">Earn points every visit and unlock more of the lounge.</p>
      </div>
      <Membership size="kiosk" />
    </div>
  );
}
