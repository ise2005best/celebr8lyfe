"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A centred dialog for the tablet screens. Escape or a tap outside closes it. */
export function Modal({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex animate-fade items-center justify-center p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-[rgba(5,5,5,0.78)]" onClick={onClose} />
      <div className={cn("relative max-h-[90dvh] w-full max-w-lg animate-rise overflow-y-auto rounded-[20px] border border-line bg-surface p-6", className)}>
        <h2 className="font-display text-[28px] leading-[1.1]">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
