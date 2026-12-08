"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** bottom: slides up from the bottom (phones, kiosk). center: dialog (tablets). */
  placement?: "bottom" | "center";
  className?: string;
  label?: string;
};

export function Sheet({ open, onClose, children, placement = "bottom", className, label }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex animate-fade flex-col" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          "relative mt-auto w-full animate-rise border-line bg-surface shadow-2xl",
          placement === "bottom" ? "max-h-[92dvh] overflow-y-auto rounded-t-xl border-t" : "m-auto max-h-[90dvh] max-w-xl overflow-y-auto rounded-lg border",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
