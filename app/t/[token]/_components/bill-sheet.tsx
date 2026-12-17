"use client";

import { useState, useTransition } from "react";
import { Photo } from "@/components/ui/photo";
import type { TabLine, TabOrder, TabView } from "@/lib/data/table";
import { formatNaira, splitEqually } from "@/lib/money";
import { cn } from "@/lib/cn";
import { removeMyLine, requestBill, startTab } from "../actions";
import { QtyBox } from "./drink-sheet";
import { BackSquare, ConfirmSheet, Handle, Rule, TButton } from "./ui";

type Props = {
  token: string;
  tableNumber: number;
  tab: TabView;
  /** Opens the call-waiter sheet. */
  onHelp: () => void;
  /** Calls the waiter straight away (the guest has already been asked). */
  onHelpNow: () => void;
  onChanged: () => void;
  onOrderMore: () => void;
};

type Status = { text: string; tone: "gold" | "ok" | "bad" | "muted" } | null;

const TONE = { gold: "text-gold", ok: "text-confirm", bad: "text-remove", muted: "text-white/50" } as const;

/** What a line's status reads as on the guest's bill. */
function statusOf(line: TabLine, order: TabOrder): Status {
  if (line.status === "removed" || line.status === "voided") return null;
  if (order.status === "awaiting_confirmation") return { text: "Waiting for your waiter to confirm", tone: "gold" };
  if (order.status === "rejected") return { text: "Not accepted", tone: "bad" };
  if (order.status === "cancelled") return { text: "Cancelled", tone: "muted" };
  if (line.voidPending) return { text: "Removal pending", tone: "muted" };
  const place = line.station === "bar" ? "bar" : "kitchen";
  switch (line.status) {
    case "sent":
      return order.confirmed ? { text: "Confirmed by waiter", tone: "ok" } : { text: `Sent to the ${place}`, tone: "ok" };
    case "preparing":
      return { text: "Being prepared", tone: "gold" };
    case "ready":
      return { text: "Ready", tone: "ok" };
    default:
      return { text: line.status === "collected" ? "Collected" : "Served", tone: "muted" };
  }
}

/** T-04…T-08, as the Figma: the live bill, remove before the waiter confirms, Pay now once everything's served, receipt. */
export function BillSheet({ token, tableNumber, tab, onHelp, onHelpNow, onChanged, onOrderMore }: Props) {
  const [paying, setPaying] = useState(false);
  const [payers, setPayers] = useState(tab.splitCount && tab.splitCount > 1 ? tab.splitCount : 1);
  const [mode, setMode] = useState<"one" | "split">(tab.splitCount && tab.splitCount > 1 ? "split" : "one");
  const [confirmRemove, setConfirmRemove] = useState<TabLine | null>(null);
  const [tooLate, setTooLate] = useState<TabLine | null>(null);
  const [askPrivate, setAskPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const settled = tab.status === "closed" || (tab.balanceKobo <= 0 && tab.paidKobo > 0);
  const count = mode === "split" ? payers : 1;
  const amounts = tab.balanceKobo > 0 ? splitEqually(tab.balanceKobo, count) : [];
  // The same shares the waiter's tablet shows: what's left, among the payers who haven't paid yet.
  const requestedAmounts = tab.splitAmounts ?? [];
  const firstPayer = (tab.splitCount ?? 1) - requestedAmounts.length + 1;
  const canPay = tab.balanceKobo > 0 && !tab.awaitingConfirmation && tab.allServed;
  const shared = tab.type === "shared";
  const lines = tab.orders.flatMap((order) => order.lines.map((line) => ({ line, order })));

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.message ?? "Something went wrong. Please try again.");
      else {
        after?.();
        onChanged();
      }
    });
  };

  return (
    <div className="flex flex-col">
      <Handle className="mt-[14px] tab:mt-[15.5px]" />
      <div className="pl-[22px] pr-[21px] tab:px-[54px]">
        <h2 className="trim mt-[11px] font-jakarta text-[20px] font-semibold tab:mt-[25.5px] tab:text-[30px] leading-none text-white">{shared ? "Table’s bill" : "Your bill"}</h2>
        <p className="mt-[9px] flex items-center gap-[5px] font-jakarta text-[10px] text-white/50 tab:mt-[13px] tab:gap-[10px] tab:text-[20px]">
          <span className="trim">Table {tableNumber}</span>
          <span className="size-[2px] rounded-full bg-white/50 tab:size-[4px]" />
          <span className="trim">{shared ? (tab.others.length ? `with ${tab.others.join(", ")}` : "shared with your table") : "just your orders"}</span>
        </p>
      </div>

      <div className="ml-[21px] mr-[21px] tab:mx-[50px]">
        <Rule className="mt-[14.5px] bg-white/20 tab:mt-[18px]" />

        {settled && (
          <Notice title={`All paid. Thank you, ${tab.me.name}.`} tone="ok">
            Your receipt is below. Ask your waiter if you&apos;d like a printed copy.
          </Notice>
        )}
        {tab.billRequested && !settled && (
          <Notice title="Your waiter is bringing the card machine">
            {requestedAmounts.length > 1 ? (
              <ul className="flex flex-col gap-[6px] tab:gap-[10px]">
                {requestedAmounts.map((a, i) => (
                  <li key={i} className="flex justify-between">
                    <span>Payer {firstPayer + i}</span>
                    <span className="text-white">{formatNaira(a)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span>To pay: {formatNaira(tab.balanceKobo)}</span>
            )}
          </Notice>
        )}

        {lines.length === 0 && <p className="trim py-[24px] text-center font-jakarta text-[10px] text-white/50 tab:py-[40px] tab:text-[20px]">No orders yet. Your items show up here as soon as you send them.</p>}
        <ul>
          {lines.map(({ line, order }) => (
            <Line
              key={line.id}
              line={line}
              status={statusOf(line, order)}
              shared={shared}
              open={confirmRemove?.id === line.id || tooLate?.id === line.id}
              onRemove={() => {
                setError(null);
                if (line.removable) setConfirmRemove(line);
                else setTooLate(line);
              }}
            />
          ))}
        </ul>

        {tab.subtotalKobo > 0 && (
          <div className="flex flex-col gap-[10px] pt-[14px] font-jakarta text-[10px] text-white tab:gap-[20px] tab:pr-[4px] tab:pt-[27px] tab:text-[20px]">
            <Row label="Subtotal" value={formatNaira(tab.subtotalKobo)} />
            <Row label={`Service fee (${pct(tab.serviceFeeBps)})`} value={formatNaira(tab.serviceFeeKobo)} />
            <Row label={`Consumption tax (${pct(tab.consumptionTaxBps)})`} value={formatNaira(tab.consumptionTaxKobo)} />
            <Row label="Total" value={formatNaira(tab.totalKobo)} strong />
          </div>
        )}

        {tab.payments.length > 0 && (
          <div className="mt-[16px] flex flex-col gap-[10px] border-t border-white/10 pt-[14px] font-jakarta text-[10px] tab:mt-[27px] tab:gap-[20px] tab:pr-[4px] tab:pt-[27px] tab:text-[20px]">
            <p className="trim text-white/50">Payments</p>
            {tab.payments.map((p) => (
              <Row
                key={p.id}
                label={
                  <>
                    {p.payer ?? "Paid"} · {p.method ?? "card"} · <span>{p.reference}</span>
                  </>
                }
                value={formatNaira(p.amountKobo)}
              />
            ))}
          </div>
        )}

        {shared && !settled && !paying && (
          <button type="button" onClick={() => setAskPrivate(true)} disabled={pending} className="relative mt-[16px] flex self-start font-jakarta text-[10px] text-white/50 underline underline-offset-2 after:absolute after:-inset-x-2 after:-inset-y-[18px] tab:mt-[27px] tab:text-[20px] tab:after:-inset-y-[12px]">
            <span className="trim">Start my own tab instead</span>
          </button>
        )}
      </div>

      <div className="sticky bottom-0 mt-[20px] bg-bg pb-[max(6px,env(safe-area-inset-bottom))] tab:mt-[43px] tab:pb-[max(14px,env(safe-area-inset-bottom))]">
        <Rule />
        <div className="flex items-baseline justify-between pl-[22px] pr-[21px] pt-[21.5px] tab:pl-[43px] tab:pr-[50px] tab:pt-[24px]">
          <span className="flex items-baseline gap-[5px] tab:gap-[9px]">
            <span className="trim font-jakarta text-[16px] font-semibold text-white tab:text-[30px]">{tab.paidKobo > 0 ? "Left to pay" : "Total"}</span>
            <span className="trim font-jakarta text-[10px] text-white/50 tab:text-[20px]">incl. service fee and tax</span>
          </span>
          <span className="trim font-jakarta text-[16px] font-medium text-white tab:text-[30px]">{formatNaira(Math.max(0, tab.balanceKobo))}</span>
        </div>
        <Rule className="mt-[21px] tab:mt-[30.5px]" />

        <div className="flex flex-col pl-[22px] pr-[21px] pt-[9.5px] tab:pl-[43px] tab:pr-[50px] tab:pt-[22px]">
          {error && !confirmRemove && <p className="trim mb-[9px] font-jakarta text-[10px] leading-[14px] text-remove tab:mb-[15px] tab:text-[20px] tab:leading-[25px]">{error}</p>}

          {settled ? (
            <TButton className="h-[30px] w-full tab:h-[50px]" onClick={() => run(() => startTab({ token, type: tab.type }), onOrderMore)} disabled={pending}>
              Start a new order
            </TButton>
          ) : paying ? (
            <>
              {shared ? (
                <div className="flex gap-[9px] tab:gap-[14px]">
                  <TButton tone={mode === "one" ? "gold" : "dark"} aria-pressed={mode === "one"} className="h-[30px] flex-1 tab:h-[50px]" onClick={() => setMode("one")}>
                    One person pays
                  </TButton>
                  <TButton
                    tone={mode === "split" ? "gold" : "dark"}
                    aria-pressed={mode === "split"}
                    className="h-[30px] flex-1 tab:h-[50px]"
                    onClick={() => {
                      setMode("split");
                      setPayers((p) => Math.max(2, p));
                    }}
                  >
                    Split equally
                  </TButton>
                </div>
              ) : (
                <p className="trim font-jakarta text-[10px] text-white/50 tab:text-[20px]">This is your own tab, so you pay for your orders only.</p>
              )}
              {mode === "split" && shared && (
                <div className="mt-[11px] flex items-center tab:mt-[20px]">
                  <span className="trim flex-1 font-jakarta text-[10px] text-white tab:text-[20px]">How many people?</span>
                  <QtyBox label="Fewer payers" onClick={() => setPayers((p) => Math.max(2, p - 1))} disabled={payers <= 2}>
                    -
                  </QtyBox>
                  <span className="trim w-[34px] text-center font-jakarta text-[10px] text-white tab:w-[48px] tab:text-[20px]" aria-label="Number of payers">
                    {payers}
                  </span>
                  <QtyBox label="More payers" onClick={() => setPayers((p) => Math.min(30, p + 1))}>
                    +
                  </QtyBox>
                </div>
              )}
              {amounts.length > 1 && (
                <p className="trim mt-[11px] font-jakarta text-[10px] text-white/50 tab:mt-[20px] tab:text-[20px]">
                  {amounts.length} payers · {formatNaira(amounts[0])} each
                  {amounts[amounts.length - 1] !== amounts[0] && ` (last pays ${formatNaira(amounts[amounts.length - 1])})`}
                </p>
              )}
              <div className="mt-[11px] flex items-center gap-[12px] tab:mt-[20px] tab:gap-[14px]">
                <BackSquare onClick={() => setPaying(false)} />
                <TButton className="h-[30px] flex-1 tab:h-[50px]" disabled={pending} onClick={() => run(() => requestBill({ token, payers: count }), () => setPaying(false))}>
                  {pending ? "Calling your waiter…" : "Call waiter to pay"}
                </TButton>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-x-[9px] gap-y-[11px] tab:flex-nowrap tab:gap-x-0">
                <TButton tone="dark" className="h-[30px] flex-1 tab:order-1 tab:h-[50px] tab:w-[145px] tab:flex-none" onClick={onOrderMore} disabled={tab.awaitingConfirmation}>
                  Order more
                </TButton>
                <TButton tone="dark" className="h-[30px] flex-1 tab:order-3 tab:ml-[15px] tab:h-[50px] tab:w-[132px] tab:flex-none" onClick={onHelp} disabled={tab.helpPending}>
                  {tab.helpPending ? "Waiter is coming" : "Call waiter"}
                </TButton>
                <TButton className="h-[30px] w-full tab:order-2 tab:ml-[14px] tab:h-[50px] tab:w-auto tab:flex-1" disabled={!canPay} onClick={() => setPaying(true)}>
                  {tab.billRequested ? "Change how we pay" : "Pay now"}
                </TButton>
              </div>
            </>
          )}
        </div>
        <p className="trim mt-[8px] px-[22px] text-center font-jakarta text-[7px] text-white/50 tab:mt-[11px] tab:text-[12px]">
          {paying
            ? "Your waiter brings the card machine. Card, transfer or USSD."
            : !settled && tab.awaitingConfirmation
              ? "You can order more and pay once your waiter confirms your first order."
              : !settled && tab.balanceKobo > 0 && !tab.allServed
                ? "You can pay once everything you’ve ordered has been served."
                : "You pay at the end, from your live bill."}
        </p>
      </div>

      <ConfirmSheet
        open={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        title={`Remove ${confirmRemove?.name ?? "this item"}?`}
        body="Your waiter hasn’t confirmed it yet, so it comes straight off your bill."
        error={confirmRemove ? error : null}
        actions={[
          {
            label: pending ? "Removing…" : "Remove it",
            tone: "outline",
            disabled: pending,
            onClick: () => confirmRemove && run(() => removeMyLine({ token, lineId: confirmRemove.id }), () => setConfirmRemove(null)),
          },
          { label: "Keep it", tone: "gold", onClick: () => setConfirmRemove(null) },
        ]}
      />

      <ConfirmSheet
        open={Boolean(tooLate)}
        onClose={() => setTooLate(null)}
        title={tooLate ? tooLateTitle(tooLate) : ""}
        body={tooLate ? `${tooLate.name} ${tooLate.status === "sent" ? `has gone to the ${tooLate.station === "bar" ? "bar" : "kitchen"}` : tooLate.status === "ready" ? "is ready" : "is being prepared"}, so it can’t be removed here. Call your waiter and they’ll check with the manager.` : ""}
        actions={[
          {
            label: tab.helpPending ? "Waiter is coming" : "Call waiter",
            tone: "gold",
            disabled: tab.helpPending,
            onClick: () => {
              setTooLate(null);
              onHelpNow();
            },
          },
          { label: "Close", tone: "outline", onClick: () => setTooLate(null) },
        ]}
      />

      <ConfirmSheet
        open={askPrivate}
        onClose={() => setAskPrivate(false)}
        title="Start your own tab?"
        body={`New orders go on your own bill, and you pay for them yourself. What’s already ordered stays on the table’s tab${tab.balanceKobo > 0 ? ` (${formatNaira(tab.balanceKobo)} so far)` : ""}, to be paid with the table.`}
        error={askPrivate ? error : null}
        actions={[
          { label: pending ? "Starting your tab…" : "Start my own tab", tone: "gold", disabled: pending, onClick: () => run(() => startTab({ token, type: "private" }), () => setAskPrivate(false)) },
          { label: "Stay on the table’s tab", tone: "outline", onClick: () => setAskPrivate(false) },
        ]}
      />
    </div>
  );
}

function tooLateTitle(line: TabLine) {
  const place = line.station === "bar" ? "bar" : "kitchen";
  if (line.status === "sent") return `This has gone to the ${place}`;
  if (line.status === "ready") return "This is ready";
  return `The ${place} has started this`;
}

const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

/** One bill line: photo, name, quantity, who ordered it, status; price and Remove on the right. */
function Line({ line, status, shared, open, onRemove }: { line: TabLine; status: Status; shared: boolean; open: boolean; onRemove: () => void }) {
  const gone = line.status === "removed" || line.status === "voided";
  const live = !gone && !line.voidPending && line.mine && line.status !== "served" && line.status !== "collected" && status?.tone !== "bad" && status?.text !== "Cancelled";
  const extra = [line.options.join(" · "), line.notes && `Note: ${line.notes}`].filter(Boolean).join(" · ");
  return (
    <li className="border-b border-white/10 pb-[13px] pt-[16px] tab:pb-[26px] tab:pr-[16px] tab:pt-[23px]">
      <div className="flex items-start">
        <Photo photo={line.photo} name={line.name} station={line.station} width={160} className={cn("size-[50px] shrink-0 rounded-[10px] tab:size-[70px] tab:rounded-[20px]", gone && "grayscale")} />
        <div className="ml-[15px] min-w-0 flex-1 pt-[10px] tab:ml-[25px] tab:pt-[9px]">
          <p className={cn("trim truncate-trim font-jakarta text-[12px] font-semibold tab:text-[24px]", gone ? "text-white/50 line-through" : "text-white")}>{line.name}</p>
          <div className="mt-[15.5px] flex items-center gap-[7px] whitespace-nowrap tab:mt-[18px] tab:gap-[14px]">
            <span className="trim font-jakarta text-[10px] text-white/50 tab:text-[20px]">X{line.quantity}</span>
            {shared && (
              <span className="flex h-[13px] min-w-[33px] items-center justify-center rounded-[2px] bg-field px-[5px] font-jakarta text-[8px] text-white tab:h-[20px] tab:min-w-[62px] tab:rounded-[4px] tab:px-[10px] tab:text-[12px]">
                <span className="trim">{line.mine ? "You" : (line.placedBy ?? "Guest")}</span>
              </span>
            )}
            {status && <span className={cn("trim truncate-trim font-inter text-[10px] tab:text-[20px]", TONE[status.tone])}>{status.text}</span>}
          </div>
          {extra && <p className="trim mt-[8px] truncate-trim font-jakarta text-[8px] text-white/50 tab:mt-[14px] tab:text-[14px]">{extra}</p>}
        </div>
        <div className="ml-[8px] flex shrink-0 flex-col items-end pt-[7px] tab:ml-[16px] tab:pt-[10px]">
          <span className={cn("trim font-jakarta text-[10px] tab:text-[20px]", gone ? "text-white/50 line-through" : "text-white")}>{formatNaira(line.unitPriceKobo * line.quantity)}</span>
          {gone ? (
            <span className="trim mt-[23px] font-jakarta text-[10px] text-white/50 tab:mt-[21.5px] tab:text-[20px]">{line.status === "voided" ? "Voided" : "Removed"}</span>
          ) : (
            live && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove ${line.name}`}
                className={cn("relative mt-[23px] flex font-jakarta text-[10px] after:absolute after:-inset-x-3 after:-inset-y-[18px] tab:mt-[21.5px] tab:text-[20px] tab:after:-inset-y-[12px]", open ? "text-remove" : "text-white/50")}
              >
                <span className="trim">Remove</span>
              </button>
            )
          )}
        </div>
      </div>
    </li>
  );
}

function Notice({ title, tone = "gold", children }: { title: string; tone?: "gold" | "ok"; children: React.ReactNode }) {
  return (
    <div className={cn("mt-[16px] rounded-[10px] bg-card px-[15px] py-[14px] ring-1 ring-inset tab:mt-[24px] tab:rounded-[20px] tab:px-[22px] tab:py-[22px]", tone === "ok" ? "ring-confirm" : "ring-gold-line")}>
      <p className={cn("trim font-jakarta text-[12px] font-semibold tab:text-[24px]", tone === "ok" ? "text-confirm" : "text-gold")}>{title}</p>
      <div className="mt-[10px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[15px] tab:text-[20px] tab:leading-[25px]">{children}</div>
    </div>
  );
}

function Row({ label, value, strong }: { label: React.ReactNode; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "font-semibold")}>
      <span className="trim">{label}</span>
      <span className="trim">{value}</span>
    </div>
  );
}
