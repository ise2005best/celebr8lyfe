"use client";

import { chime, unlockSound, useSoundOn } from "./use-alert-sound";

/**
 * Browsers keep sound off until someone taps the page. Staff screens that stay signed in open without a tap, so
 * new tickets and alerts would arrive silently: this bar asks for the one tap, then disappears.
 */
export function SoundBanner({ what }: { what: string }) {
  const on = useSoundOn();
  if (on) return null;
  return (
    <button
      type="button"
      onClick={() => {
        unlockSound();
        setTimeout(() => chime("ticket"), 50);
      }}
      className="flex min-h-14 w-full items-center justify-center gap-2 bg-gold px-4 text-base font-semibold text-black"
    >
      Sound is off. Tap here to hear {what}.
    </button>
  );
}
