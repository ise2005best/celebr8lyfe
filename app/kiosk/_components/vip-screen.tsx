"use client";

import { KioskButton, KioskPage, KioskPill } from "./chrome";

/** K-10 (v2, 22 Dec): VIP Membership says Coming soon on the kiosk. Points come with a phone number at the table. */
export function VipScreen({ onBack }: { onBack: () => void }) {
  return (
    <ComingSoon
      title="VIP Membership"
      heading="Points for every visit"
      body="Soon you'll earn points each time you pay, across three levels: Classic, Gold and Black."
      onBack={onBack}
    />
  );
}

/** K-11: Book an Experience until M3 (details to be agreed). */
export function ExperienceScreen({ onBack }: { onBack: () => void }) {
  return (
    <ComingSoon
      title="Book an Experience"
      heading="Private events"
      body="Private tastings, birthdays and celebrations, booked right here. For now, ask any of our team."
      onBack={onBack}
    />
  );
}

function ComingSoon({ title, heading, body, onBack }: { title: string; heading: string; body: string; onBack: () => void }) {
  return (
    <KioskPage title={title} onBack={onBack}>
      <div className="mt-[2.6rem] rounded-[1.03rem] border border-line bg-surface p-[2.07rem] text-center">
        <KioskPill gold>Coming soon</KioskPill>
        <h2 className="mb-[0.43rem] mt-[1.03rem] font-display text-[2.6rem] leading-[1.1]">{heading}</h2>
        <p className="mx-auto max-w-[33.6rem] text-[1.08rem] text-muted">{body}</p>
      </div>
      <div className="mt-auto pt-[1.3rem]">
        <KioskButton block variant="tint" onClick={onBack}>
          Back to start
        </KioskButton>
      </div>
    </KioskPage>
  );
}
