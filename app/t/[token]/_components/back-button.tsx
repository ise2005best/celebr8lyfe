"use client";

import { IconArrowLeft } from "@/components/ui/icons";

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Back" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-raised active:opacity-75">
      <IconArrowLeft className="h-5 w-5" />
    </button>
  );
}
