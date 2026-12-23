"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A centred dialog for the tablet screens. Escape or a tap outside closes it. `className` replaces the panel's default
 * width, corners, edge and padding (classes aren't merged, so they would otherwise compete).
 */
export function Modal({ title, eyebrow, sub, onClose, children, className }: { title: string; eyebrow?: string; sub?: ReactNode; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex animate-fade items-center justify-center p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-[rgba(5,5,5,0.78)]" onClick={onClose} />
      <div className={cn("relative max-h-[90dvh] w-full animate-rise overflow-y-auto bg-surface", className ?? "max-w-lg rounded-[20px] border border-line p-6")}>
        {eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-gold">{eyebrow}</p>}
        <h2 className="font-display text-[28px] leading-[1.1]">{title}</h2>
        {sub && <div className="mt-1.5 text-sm text-muted">{sub}</div>}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
