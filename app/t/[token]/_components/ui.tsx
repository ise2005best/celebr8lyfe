"use client";

import { useEffect, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";
import { Wordmark } from "@/components/ui/wordmark";
import { cn } from "@/lib/cn";

// Building blocks for the table QR, measured from the Figma (17 Dec): phone frames 402 px wide, and `tab:` for the
// tablet frames 834 px wide. Sizes are the Figma's own px values. `trim` measures text from cap height to baseline,
// like Figma does.

/** The Figma's chevron (a 44 px PNG). Size it with className (e.g. size-[20px] tab:size-[44px]). Mirrored for "back". */
export function Chevron({ tone = "white", back, className }: { tone?: "white" | "black"; back?: boolean; className?: string }) {
  return (
    // A fixed 44 px asset from the Figma; next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/figma/chevron-${tone}.png`} alt="" width={44} height={44} draggable={false} className={cn("shrink-0", back && "-scale-x-100", className)} />
  );
}

type HeaderProps = {
  tableNumber: number;
  onHome: () => void;
  onCallWaiter: () => void;
  helpPending: boolean;
  /** The phone home frame sits 2 px higher and its Call waiter has the faint gold edge. */
  home?: boolean;
};

/** Every page's top bar: the No. 8 Reserve logo (back to the table's home), table number beside it, Call waiter, then a white rule. */
export function TableHeader({ tableNumber, onHome, onCallWaiter, helpPending, home }: HeaderProps) {
  return (
    <header className={cn("relative shrink-0 tab:h-[107px]", home ? "h-[66px]" : "h-[69px]")}>
      <Wordmark
        onClick={onHome}
        className={cn(
          "absolute left-[15px] text-[25px] after:absolute after:-inset-x-1 after:-inset-y-0 tab:left-[40px] tab:top-[16px] tab:text-[40px]",
          home ? "top-[10px]" : "top-[11px]",
        )}
      />
      <p className={cn("trim absolute left-[110px] font-jakarta text-[10px] text-white/80 tab:left-[194px] tab:top-[48px] tab:text-[16px]", home ? "top-[30px]" : "top-[31px]")}>Table {tableNumber}</p>
      <button
        type="button"
        onClick={onCallWaiter}
        disabled={helpPending}
        className={cn(
          "absolute right-[15px] flex h-[28px] min-w-[81px] items-center justify-center rounded-[6px] border bg-card px-[10px] font-jakarta text-[10px] text-white/80 backdrop-blur-[1.5px] after:absolute after:-inset-y-2 after:-inset-x-1 active:opacity-75 disabled:opacity-100",
          "tab:right-[40px] tab:top-[31px] tab:h-[46px] tab:min-w-[138px] tab:rounded-[10px] tab:px-[19px] tab:text-[20px] tab:after:inset-0",
          home ? "top-[19px] border-gold-line" : "top-[21px] border-gold",
        )}
      >
        <span className="trim">{helpPending ? "Waiter is coming" : "Call waiter"}</span>
      </button>
      <div className={cn("absolute inset-x-[7px] h-px bg-white tab:inset-x-[22px] tab:top-[106px]", home ? "top-[65px]" : "top-[68px]")} />
    </header>
  );
}

type Tone = "gold" | "dark" | "outline" | "card" | "muted";

const TONES: Record<Tone, string> = {
  gold: "bg-gold text-[#0a0a0a] font-medium disabled:bg-field disabled:text-white/50",
  dark: "bg-field text-white",
  outline: "border border-gold-line bg-bg text-white/80",
  card: "border border-gold-line bg-card text-white/80 disabled:opacity-50",
  /** Looks unavailable but still takes the tap (Join shows what's missing when tapped too early). */
  muted: "bg-field text-white/50",
};

/** A Figma button: 5 px corners and 10 px text on a phone, 10 px corners and 20 px text on a tablet. Callers size it. */
export function TButton({ tone = "gold", className, children, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type={type}
      className={cn(
        "relative flex select-none items-center justify-center rounded-[5px] font-jakarta text-[10px] after:absolute after:-inset-y-[7px] after:inset-x-0 active:opacity-80 disabled:cursor-not-allowed tab:rounded-[10px] tab:text-[20px]",
        TONES[tone],
        className,
      )}
      {...props}
    >
      <span className="trim whitespace-nowrap">{children}</span>
    </button>
  );
}

/**
 * A field: 35 px with 10 px text on a phone, 62 px with 20 px text on a tablet. On the phone the input is 16 px scaled
 * to 62.5 %, so phones don't zoom in on focus (iOS zooms into any field under 16 px).
 */
export function Field({ inset = 16, tabInset = 22, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { inset?: number; tabInset?: number }) {
  const pad = { "--pad": `${inset / 0.625}px`, "--tab-pad": `${tabInset}px` } as CSSProperties;
  return (
    <div className={cn("relative h-[35px] overflow-hidden rounded-[5px] bg-field tab:h-[62px] tab:rounded-[10px]", className)}>
      <input
        {...props}
        style={pad}
        className="absolute left-0 top-0 h-[160%] w-[160%] origin-top-left scale-[0.625] bg-transparent px-[var(--pad)] font-jakarta text-[16px] text-white outline-none placeholder:text-white/50 tab:h-full tab:w-full tab:scale-100 tab:px-[var(--tab-pad)] tab:text-[20px]"
      />
    </div>
  );
}

/** The grab handle at the top of a sheet: a 5 px line with round ends, 45 wide on a phone and 101 on a tablet. */
export function Handle({ className }: { className?: string }) {
  return <div className={cn("mx-auto h-[5px] w-[45px] shrink-0 rounded-full bg-white/20 tab:w-[101px]", className)} />;
}

type SheetProps = {
  open: boolean;
  onClose: () => void;
  label?: string;
  children: ReactNode;
  /** The thin gold edge along the top (sheets that start with a photo have none). */
  edge?: boolean;
  /** Stacks above another sheet (remove and call-waiter confirmations). */
  raised?: boolean;
};

/** Bottom sheet as drawn in the Figma: 30 px top corners, page black, no dimming behind it. Tap outside to close. */
export function TableSheet({ open, onClose, label, children, edge = true, raised }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className={cn("fixed inset-0 flex animate-fade flex-col", raised ? "z-[60]" : "z-50")} role="dialog" aria-modal="true" aria-label={label}>
      {/* Tapping outside closes; screen readers use the sheet's own buttons or Escape. */}
      <button type="button" aria-hidden tabIndex={-1} className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className="relative mx-auto mt-auto w-full max-w-[30rem] animate-rise tab:max-w-[834px]">
        <div className={cn("max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-t-[30px] bg-bg no-scrollbar", edge && "border-t border-gold-line tab:border-t-0")}>{children}</div>
        {/* On a tablet the edge runs down both sides too. Figma draws it inside the sheet, so it sits over the content instead of pushing it 1 px in. */}
        {edge && <div aria-hidden className="pointer-events-none absolute inset-0 hidden rounded-t-[30px] border-x border-t border-gold-line tab:block" />}
      </div>
    </div>
  );
}

/** Thin full-width rule (white at 10 %), as under sheet lists and above sheet buttons. */
export function Rule({ className }: { className?: string }) {
  return <div className={cn("h-px bg-white/10", className)} />;
}

/** The back square (20 px on a phone, 36 on a tablet): card fill, faint gold edge, mirrored chevron. Tap area 44 px. */
export function BackSquare({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back"
      className="relative flex size-[20px] shrink-0 items-center justify-center rounded-[5px] border border-gold-line bg-card after:absolute after:-inset-3 active:opacity-75 tab:size-[36px] tab:rounded-[10px] tab:after:-inset-1"
    >
      <Chevron back className="size-[11.5px] tab:size-[20.7px]" />
    </button>
  );
}

/** A page's title row under the header: back square, the serif title, and an optional action on the right. */
export function TitleRow({ title, onBack, action }: { title: string; onBack: () => void; action?: ReactNode }) {
  return (
    <div className="relative flex h-[28px] items-start pl-[22px] pr-[21px] tab:h-[46px] tab:pl-[54px] tab:pr-[50px]">
      <div className="mt-[3px] tab:mt-[5px]">
        <BackSquare onClick={onBack} />
      </div>
      <h1 className="trim ml-[11px] mt-[3px] font-display text-[30px] leading-none text-white tab:ml-[20px] tab:mt-[5px] tab:text-[50px]">{title}</h1>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

type ConfirmAction = { label: string; tone: "gold" | "outline"; onClick: () => void; disabled?: boolean };

/**
 * The short sheet the Figma uses to confirm something (call waiter, remove an item, "too late"): handle, title, a line
 * of text, two buttons (stacked on a phone, side by side on a tablet). It sits above any other sheet.
 */
export function ConfirmSheet({ open, onClose, title, body, actions, error }: { open: boolean; onClose: () => void; title: string; body: ReactNode; actions: [ConfirmAction, ConfirmAction]; error?: string | null }) {
  return (
    <TableSheet open={open} onClose={onClose} label={title} raised>
      <div className="flex flex-col pb-[max(35px,env(safe-area-inset-bottom))] pl-[22px] pr-[21px] tab:pb-[max(53px,env(safe-area-inset-bottom))] tab:pl-[39px] tab:pr-[54px]">
        <Handle className="mt-[10px] tab:mt-[7.5px]" />
        <h2 className="trim mt-[14px] font-jakarta text-[20px] font-semibold leading-none text-white tab:mt-[20.5px] tab:text-[30px]">{title}</h2>
        <p className="trim mt-[8px] max-w-[300px] font-jakarta text-[10px] leading-[14px] text-white/50 tab:mt-[15px] tab:max-w-[560px] tab:text-[20px] tab:leading-[25px]">{body}</p>
        {error && <p className="trim mt-[8px] font-jakarta text-[10px] leading-[14px] text-remove tab:mt-[15px] tab:text-[20px] tab:leading-[25px]">{error}</p>}
        <div className="mt-[14px] flex flex-col gap-[10px] tab:mt-[24px] tab:grid tab:auto-cols-fr tab:grid-flow-col tab:gap-[21px]">
          {actions.map((a) => (
            <TButton key={a.label} tone={a.tone} className="h-[30px] w-full tab:h-[46px]" onClick={a.onClick} disabled={a.disabled}>
              {a.label}
            </TButton>
          ))}
        </div>
      </div>
    </TableSheet>
  );
}
