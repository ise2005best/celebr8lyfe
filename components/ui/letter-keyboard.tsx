"use client";

import { IconDelete } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

type Props = {
  onLetter: (letter: string) => void;
  onBackspace: () => void;
  onSpace: () => void;
  className?: string;
};

/**
 * A large on-screen keyboard for names on the kiosk, so guests type on big keys at arm's length instead of the
 * device's own small keyboard (which also covers half the screen). v2 (22 Dec): every letter key is a tenth of the
 * width, Delete sits at the end of the last letter row, Space below; the page's own button moves on.
 */
export function LetterKeyboard({ onLetter, onBackspace, onSpace, className }: Props) {
  const key = "flex h-[3.88rem] items-center justify-center rounded-[0.6rem] bg-overlay text-[1.42rem] font-semibold text-[#e8e4da] select-none active:opacity-75";
  // Ten keys and nine gaps of 0.35rem fill a row, so one key is a tenth of what's left.
  const width = "basis-[calc((100%-3.15rem)/10)]";
  return (
    <div className={cn("flex flex-col gap-[0.35rem]", className)} role="group" aria-label="Keyboard">
      {ROWS.map((row, i) => (
        <div key={row} className="flex justify-center gap-[0.35rem]">
          {[...row].map((l) => (
            <button key={l} type="button" className={cn(key, width, "shrink-0 grow-0")} onClick={() => onLetter(l)}>
              {l}
            </button>
          ))}
          {i === 2 && (
            <button type="button" className={cn(key, "shrink-0 grow-0 basis-[calc((100%-3.15rem)/10*1.6)]")} onClick={onBackspace} aria-label="Delete">
              <IconDelete className="size-[1.4rem]" />
            </button>
          )}
        </div>
      ))}
      <div className="flex justify-center">
        <button type="button" className={cn(key, "basis-[60%] text-[1.03rem]")} onClick={onSpace} aria-label="Space">
          Space
        </button>
      </div>
    </div>
  );
}
