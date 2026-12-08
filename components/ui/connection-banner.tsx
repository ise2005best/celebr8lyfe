"use client";

/** Shown when live updates drop. Screens keep working from what they have and catch up on reconnect. */
export function ConnectionBanner({ online }: { online: boolean }) {
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-warn px-4 py-2 text-sm font-semibold text-black">
      <span className="h-2 w-2 animate-pulse rounded-full bg-black" />
      Reconnecting… you can keep going, changes will catch up.
    </div>
  );
}
