"use client";

import { Button } from "@/components/ui/button";

const COPY = {
  experience: {
    title: "Book an Experience",
    body: "Private tastings, birthdays and celebrations, booked right here. Coming soon. For now, ask any of our team.",
  },
  store: {
    title: "Store Services",
    body: "Coming soon. For now, ask any of our team.",
  },
};

/** K-11 placeholders: Book an Experience until M3 (details to be agreed); Store Services stays out of scope. */
export function SoonScreen({ what, onBack, onOrder }: { what: "experience" | "store"; onBack: () => void; onOrder: () => void }) {
  const { title, body } = COPY[what];
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-12 text-center">
      <span className="rounded-lg bg-gold-soft px-3 py-1.5 text-base font-medium text-gold">Coming soon</span>
      <h1 className="text-[2.75rem] font-semibold tracking-tight">{title}</h1>
      <p className="max-w-[30rem] text-xl text-muted">{body}</p>
      <div className="mt-6 flex gap-4">
        <Button variant="secondary" size="xl" onClick={onBack}>
          Back
        </Button>
        <Button size="xl" onClick={onOrder}>
          Order a drink
        </Button>
      </div>
    </div>
  );
}
