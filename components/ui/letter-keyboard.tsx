"use client";

import { cn } from "@/lib/cn";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

type Props = {
  onLetter: (letter: string) => void;
  onBackspace: () => void;
  onSpace: () => void;
  onDone: () => void;
  doneLabel?: string;
  doneDisabled?: boolean;
  className?: string;
};

/**
 * A large on-screen keyboard for names on the kiosk, so guests type on big keys at arm's length instead of the
 * device's own small keyboard (which also covers half the screen).
 */
export function LetterKeyboard({ onLetter, onBackspace, onSpace, onDone, doneLabel = "Done", doneDisabled, className }: Props) {
  // `cn` only joins classes, so colours stay out of the shared base: each key sets its own.
  const base = "flex h-[4.25rem] flex-1 items-center justify-center rounded-xl font-medium transition select-none";
  const key = cn(base, "bg-raised text-[1.6rem] text-fg active:bg-overlay");
  return (
    <div className={cn("flex flex-col gap-2.5", className)} role="group" aria-label="Keyboard">
      {ROWS.map((row, i) => (
        <div key={row} className={cn("flex gap-2.5", i === 1 && "px-[4%]", i === 2 && "px-[10%]")}>
          {[...row].map((l) => (
            <button key={l} type="button" className={key} onClick={() => onLetter(l)}>
              {l}
            </button>
          ))}
        </div>
      ))}
      <div className="flex gap-2.5">
        <button type="button" className={cn(base, "flex-[1.3] bg-raised text-lg text-muted active:bg-overlay")} onClick={onBackspace}>
          Delete
        </button>
        <button type="button" className={cn(base, "flex-[3] bg-raised text-lg text-muted active:bg-overlay")} onClick={onSpace} aria-label="Space">
          Space
        </button>
        <button
          type="button"
          className={cn(base, "flex-[1.3] text-lg font-semibold", doneDisabled ? "bg-raised text-subtle" : "bg-gold text-black active:opacity-75")}
          onClick={onDone}
          disabled={doneDisabled}
        >
          {doneLabel}
        </button>
      </div>
    </div>
  );
}
