"use client";

import { soldOutIn } from "@/lib/drinks";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { IconCalendar, IconCheck, IconClock, IconX } from "@/components/ui/icons";
import { Photo } from "@/components/ui/photo";
import { Pill } from "@/components/ui/pill";
import { cartToOrderLines, useCart } from "@/components/ordering/use-cart";
import type { TableInfo, TabView } from "@/lib/data/table";
import { hhmm } from "@/components/staff/format";
import { formatNaira } from "@/lib/money";
import { useLive } from "@/lib/realtime/use-live";
import type { CartLine, Menu, MenuItem } from "@/lib/types";
import { askForHelp, recordScan, sendTableOrder, startTab } from "../actions";
import { BillPage, RemovableLines } from "./bill-page";
import { TableBuilder } from "./builder";
import { DrinkPage } from "./drink-page";
import { Home } from "./home";
import { JoinForm } from "./join-form";
import { MenuView } from "./menu";
import { NotSentPage, OrderPage } from "./order-page";
import { PaySummary } from "./pay-summary";
import { Receipt } from "./receipt";
import { Badge, Btn, Card, Centered, ConfirmSheet, Page, Sheet, TableHeader, TitleRow } from "./ui";

type Screen = "home" | "menu" | "builder" | "item" | "order" | "bill" | "pay" | "vip" | "book" | "waiting" | "rejected" | "not-sent" | "receipt" | "reserved";
type Notice = (({ kind: "confirmed"; title: string } | { kind: "called"; title: string; sub: string } | { kind: "text"; message: string }) & { ms?: number }) | null;

/** Everything on the tab is paid: the receipt page takes over from the bill. */
const isSettled = (t: TabView | null) => Boolean(t && (t.status === "closed" || (t.balanceKobo <= 0 && t.paidKobo > 0)));

// One scan row per page open, even with React's double effects in development.
const scanned = new Map<string, Promise<string | null>>();

// Sub-pages that Escape leaves (back), as the sheets they replaced did.
const SUB_PAGES: Screen[] = ["menu", "builder", "item", "order", "bill", "pay", "vip", "book"];

/** helpPending: someone at the table has called the waiter, who hasn't answered yet (with or without a tab). */
type Props = { token: string; table: TableInfo; menu: Menu; tab: TabView | null; helpPending: boolean };

/**
 * T-01…T-09: the guest's phone at a table, as the v2 Figma (22 Dec). Every step is its own page under the header;
 * only confirmations (call waiter, remove, start my own bill) are sheets. Browse freely; name and phone are asked for
 * once, on Your order at the first send.
 */
export function TableApp({ token, table, menu, tab, helpPending: tableHelp }: Props) {
  const router = useRouter();
  // The pages visited, so Back returns to the page the guest came from.
  const [stack, setStack] = useState<Screen[]>(["home"]);
  // R-06: a booking holds this free table and the guest has no open tab here: nothing can be ordered until the
  // waiter seats the party. Seating pings table:<id>, so the page opens up by itself.
  const reserved = Boolean(table.reservedAt) && !(tab && tab.status === "open");
  const screen: Screen = reserved ? "reserved" : stack[stack.length - 1];
  const [item, setItem] = useState<{ item: MenuItem; featured?: string } | null>(null);
  const [calling, setCalling] = useState(false);
  const [joinToCall, setJoinToCall] = useState(false);
  // The server said this guest isn't on the table's tab: Your order asks them to join first.
  const [mustJoin, setMustJoin] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  // The order waiting for the waiter, watched so the guest hears when it's confirmed or turned down.
  const [watchId, setWatchId] = useState<string | null>(() => tab?.orders.find((o) => o.status === "awaiting_confirmation")?.id ?? null);
  const [lastSent, setLastSent] = useState<CartLine[]>([]);
  const [rejectedReason, setRejectedReason] = useState<string | null>(null);
  const [starting, startNew] = useTransition();
  const cart = useCart();

  const openTab = tab && tab.status === "open" ? tab : null;
  const waiter = table.waiterName;
  const helpPending = tableHelp || Boolean(openTab?.helpPending);
  const { online } = useLive(["menu", `table:${table.id}`, ...(tab ? [`tab:${tab.tabId}`] : [])], { pollMs: 15_000 });

  useEffect(() => {
    if (!scanned.has(token)) scanned.set(token, recordScan(token).then((r) => (r.ok ? r.data : null)));
    scanned.get(token)!.then(setScanId);
  }, [token]);

  const show = (next: NonNullable<Notice>, ms: number) => setNotice({ ...next, ms });
  const flash = (message: string, ms = 2200) => show({ kind: "text", message }, ms);

  // Each notice clears itself after its time.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.ms ?? 2200);
    return () => clearTimeout(t);
  }, [notice]);

  const go = (next: Screen) => setStack((s) => (next === "home" ? ["home"] : s[s.length - 1] === next ? s : [...s, next]));
  /** Swaps the current page, so Back skips it (Your order → Waiting, Waiting → Menu). */
  const replace = (next: Screen) => setStack((s) => [...s.slice(0, -1), next]);
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : ["home"]));

  // A new page starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  // Escape leaves a sub-page, unless a sheet is open (the sheet closes instead).
  useEffect(() => {
    if (!SUB_PAGES.includes(screen)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="dialog"]')) return;
      setStack((s) => (s.length > 1 ? s.slice(0, -1) : ["home"]));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen]);

  // The waiter confirmed or turned down the order we're watching (checked whenever the tab refreshes).
  const [seenTab, setSeenTab] = useState(tab);
  if (tab !== seenTab) {
    setSeenTab(tab);
    // Paid while the guest watches (the last POS payment): the receipt page opens by itself.
    if (isSettled(tab) && !isSettled(seenTab) && seenTab?.tabId === tab?.tabId) setStack(["home", "receipt"]);
    const order = watchId ? tab?.orders.find((o) => o.id === watchId) : undefined;
    if (order && order.status !== "awaiting_confirmation") {
      setWatchId(null);
      if (order.status === "rejected") {
        setRejectedReason(order.rejectedReason);
        setStack(["home", "rejected"]);
      } else {
        if (order.status === "sent" || order.status === "completed") show({ kind: "confirmed", title: "Order confirmed" }, 6000);
        if (screen === "waiting") replace("menu");
      }
    }
  }

  const quickAdd = (menuItem: MenuItem, quantity = 1, notes?: string) => {
    cart.add({ menuItemId: menuItem.id, name: menuItem.name, unitPriceKobo: menuItem.priceKobo, quantity, notes, photo: menuItem.photo });
    flash(`${quantity} × ${menuItem.name} added`, 1600);
  };

  const openItem = (menuItem: MenuItem, featured?: string) => {
    setItem({ item: menuItem, featured });
    go("item");
  };

  const plainLine = (menuItem: MenuItem) => cart.lines.find((l) => l.menuItemId === menuItem.id && !l.notes);

  const doSend = () => {
    setSendError(null);
    startSend(async () => {
      const lines = cart.lines;
      let res: Awaited<ReturnType<typeof sendTableOrder>>;
      try {
        res = await sendTableOrder({ token, lines: cartToOrderLines(lines) });
      } catch {
        // An order tapped offline is held by Next (useOffline) and resent once the connection is back, so this
        // only catches a send that failed outright: nothing was sent, and the cart stays for Try again.
        replace("not-sent");
        return;
      }
      if (!res.ok) {
        if (res.code === "guest_not_on_tab") {
          setMustJoin(true);
          replace("order");
          return;
        }
        setSendError(res.message);
        replace("order");
        return;
      }
      setLastSent(lines);
      cart.clear();
      router.refresh();
      if (res.data.status === "awaiting_confirmation") {
        setWatchId(res.data.orderId);
        replace("waiting");
      } else {
        back();
        show({ kind: "confirmed", title: `Order #${res.data.orderNumber} sent` }, 6000);
      }
    });
  };

  const callNow = () => {
    setCalling(false);
    doHelp();
  };

  // Anyone at the table can call, joined or not (22 Dec). Before migration 20261222000100 is applied the server still
  // needs a tab, so a guest who hasn't joined is asked to join first.
  const doHelp = async () => {
    const res = await askForHelp(token);
    if (res.ok) {
      show({ kind: "called", title: `${waiter ?? "Your waiter"} has been called`, sub: `They’re on their way to Table ${table.number}.` }, 4000);
      router.refresh();
    } else if (res.code === "guest_not_on_tab") setJoinToCall(true);
    else flash(res.message, 3000);
  };

  const newOrder = () => {
    if (!tab) return;
    startNew(async () => {
      const res = await startTab({ token, type: tab.type });
      if (!res.ok) {
        flash(res.message, 3000);
        return;
      }
      router.refresh();
      setStack(["home", "menu"]);
    });
  };

  const editRejected = () => {
    for (const { key, ...rest } of lastSent) if (key) cart.add(rest);
    setStack(lastSent.length ? ["home", "menu", "order"] : ["home", "menu"]);
  };

  const watched = tab?.orders.find((o) => o.id === watchId);
  // The bill pill shows everywhere but the bill page itself (until the waiter is bringing the POS), Summary and the
  // full-page states; the order pill wherever the guest can still add to the cart.
  const browsing = ["home", "menu", "builder", "item", "vip", "book"].includes(screen);
  const showCartBar = browsing && cart.count > 0;
  const showPill = Boolean(tab) && (browsing || screen === "waiting" || (screen === "bill" && Boolean(openTab?.billRequested)));
  const billTitle = tab?.type === "private" ? "Your bill" : "Table’s bill";

  return (
    <>
      <ConnectionBanner online={online} />
      <TableHeader
        tableNumber={table.number}
        onHome={() => {
          if (screen === "home") window.scrollTo({ top: 0, behavior: "smooth" });
          else go("home");
        }}
        onCallWaiter={() => setCalling(true)}
        helpPending={helpPending}
      />

      {screen === "home" && (
        <Home
          tableNumber={table.number}
          guestName={tab?.me.name ?? null}
          featured={menu.featured}
          onMenu={() => go("menu")}
          onBuild={() => go("builder")}
          onBook={() => go("book")}
          onVip={() => go("vip")}
          onFeatured={() => menu.featured && openItem(menu.featured.item, menu.featured.headline)}
          onAddFeatured={() => menu.featured && quickAdd(menu.featured.item)}
        />
      )}
      {screen === "menu" && (
        <MenuView
          menu={menu}
          onBack={back}
          onOpen={(menuItem) => openItem(menuItem)}
          onBuild={() => go("builder")}
          quantityOf={(menuItem) => plainLine(menuItem)?.quantity ?? 0}
          onSetQuantity={(menuItem, q) => {
            const line = plainLine(menuItem);
            if (line) cart.setQuantity(line.key, Math.min(50, q));
            else if (q > 0) cart.add({ menuItemId: menuItem.id, name: menuItem.name, unitPriceKobo: menuItem.priceKobo, quantity: 1, photo: menuItem.photo });
          }}
        />
      )}
      {screen === "builder" && (
        <TableBuilder
          options={menu.drinkOptions}
          rules={menu.rules}
          onBack={back}
          onAdd={(line) => {
            cart.add(line);
            flash(`${line.name} added`, 1600);
          }}
        />
      )}
      {screen === "item" && item && (
        <DrinkPage
          key={item.item.id}
          item={item.item}
          featuredHeadline={item.featured}
          onBack={back}
          onAdd={(qty, notes) => {
            quickAdd(item.item, qty, notes);
            back();
          }}
        />
      )}
      {screen === "order" && (
        <OrderPage
          cart={cart}
          soldOut={(line) => soldOutIn(menu, line)}
          join={
            !tab || mustJoin ? (
              <JoinForm
                token={token}
                tableNumber={table.number}
                scanId={scanId}
                actionLabel="Join and send order"
                onJoined={() => {
                  setMustJoin(false);
                  router.refresh();
                  doSend();
                }}
              />
            ) : null
          }
          firstOrder={!openTab || openTab.orders.every((o) => o.status === "rejected" || o.status === "cancelled")}
          waiting={Boolean(openTab?.awaitingConfirmation)}
          sending={sending}
          error={sendError}
          onBack={back}
          onSend={doSend}
        />
      )}
      {screen === "bill" && tab && (
        <section aria-label={billTitle}>
          <BillPage
            token={token}
            tableNumber={table.number}
            tab={tab}
            waiter={waiter}
            onBack={back}
            onPay={() => go("pay")}
            onHelp={() => setCalling(true)}
            onHelpNow={doHelp}
            onChanged={() => router.refresh()}
            onOrderMore={() => go("menu")}
          />
        </section>
      )}
      {screen === "pay" && openTab && (
        <PaySummary
          token={token}
          tab={openTab}
          onBack={back}
          onRequested={() => {
            router.refresh();
            back();
          }}
        />
      )}
      {screen === "vip" && (
        <ComingSoon title="VIP Membership" heading="Points for every visit" onBack={back}>
          Soon you’ll earn points each time you pay. Give your phone number when you join a table to start collecting.
        </ComingSoon>
      )}
      {screen === "book" && (
        <ComingSoon title="Book The Lounge" heading="Your next celebration" onBack={back}>
          Private tastings, birthdays and celebrations, booked from your phone. For now, ask any of our team.
        </ComingSoon>
      )}
      {screen === "receipt" && tab && isSettled(tab) && <Receipt tableNumber={table.number} tab={tab} onNewOrder={newOrder} pending={starting} />}

      {screen === "waiting" && (
        <Centered
          badge={
            <Badge tone="gold">
              <IconClock className="size-[30px]" />
            </Badge>
          }
          title="Waiting for confirmation"
          sub={`Your order has been sent to the waiter. ${waiter ?? "Your waiter"} will confirm it before it’s made.`}
        >
          <Card className="mt-[28px] w-full px-[16px] text-left">
            {watched && tab ? (
              <RemovableLines
                token={token}
                lines={watched.lines.map((line) => ({ line, order: watched }))}
                shared={tab.type === "shared"}
                helpPending={helpPending}
                onHelpNow={doHelp}
                onChanged={() => router.refresh()}
              />
            ) : (
              // Until the bill refreshes, the lines just sent.
              <ul>
                {lastSent.map((l) => (
                  <li key={l.key} className="flex items-center gap-[12px] border-b border-[#1f1d19] py-[16px] last:border-b-0">
                    <Photo photo={l.photo ?? null} name={l.name} width={120} className="size-[48px] shrink-0 rounded-[10px]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-bold leading-[20.3px] text-fg">
                        {l.name} <span className="font-normal text-muted">x{l.quantity}</span>
                      </p>
                      <Pill tone="gold" className="mt-[6px]">
                        Waiting
                      </Pill>
                    </div>
                    <span className="shrink-0 text-[14px] font-bold leading-[20.3px] text-fg">{formatNaira(l.unitPriceKobo * l.quantity)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Btn variant="tint" className="mt-[16px] w-full" onClick={() => replace("menu")}>
            Back to menu
          </Btn>
        </Centered>
      )}

      {screen === "reserved" && table.reservedAt && (
        <Centered
          middle
          badge={
            <Badge tone="gold">
              <IconCalendar className="size-[30px]" />
            </Badge>
          }
          title="This table is reserved"
          sub={`It’s booked for ${hhmm(table.reservedAt)}. Nobody can order or open a tab here until your waiter seats your party.`}
        >
          <Btn variant="tint" className="mt-[24px] w-full" disabled={helpPending} onClick={() => setCalling(true)}>
            {helpPending ? "Waiter is coming" : "Call waiter"}
          </Btn>
        </Centered>
      )}

      {screen === "not-sent" && <NotSentPage cart={cart} tableNumber={table.number} waiter={waiter} sending={sending} onRetry={doSend} onMenu={() => setStack(["home", "menu"])} />}

      {screen === "rejected" && (
        <Centered
          middle
          badge={
            <Badge tone="neutral">
              <IconX className="size-[28px]" />
            </Badge>
          }
          title="We couldn’t take that order"
          sub={
            rejectedReason
              ? `${waiter ?? "Your waiter"} says: “${rejectedReason.trim().replace(/[.!]+$/, "")}.” Nothing was added to your bill.`
              : `${waiter ?? "Your waiter"} couldn’t take it. Nothing was added to your bill.`
          }
        >
          <div className="flex w-full flex-col gap-[10px] px-[8px] pt-[24px]">
            <Btn className="w-full" onClick={editRejected}>
              Edit order
            </Btn>
            <Btn variant="tint" className="w-full" onClick={() => setCalling(true)}>
              Call waiter
            </Btn>
          </div>
        </Centered>
      )}

      {/* v2 (22 Dec): the order so far and the live bill as two pills, bottom right on every page (T-04). */}
      {(showCartBar || showPill) && (
        <div
          role={showCartBar ? "region" : undefined}
          aria-label={showCartBar ? "Your order so far" : undefined}
          className="pointer-events-none fixed bottom-[calc(28px+env(safe-area-inset-bottom))] right-[max(12px,calc(50vw-240px+12px))] z-40 flex items-center gap-[10px] font-jakarta text-[14px] font-semibold tab:bottom-[calc(36px+env(safe-area-inset-bottom))] tab:right-[max(24px,calc(50vw-417px+24px))]"
        >
          {showCartBar && (
            <button
              type="button"
              onClick={() => go("order")}
              aria-label={`${cart.count} ${cart.count === 1 ? "item" : "items"}, ${formatNaira(cart.totalKobo)}. View order`}
              className="pointer-events-auto flex min-h-[52px] animate-rise items-center justify-center rounded-full bg-overlay px-[20px] text-fg shadow-[0_8px_12px_rgba(0,0,0,0.5)] active:opacity-80"
            >
              {cart.count} {cart.count === 1 ? "item" : "items"} • View order
            </button>
          )}
          {showPill && tab && (
            <button
              type="button"
              onClick={() => (isSettled(tab) ? go("receipt") : go("bill"))}
              aria-label={isSettled(tab) ? "Open your receipt" : tab.type === "shared" ? "Open the table's live bill" : "Open your live bill"}
              className="pointer-events-auto flex min-h-[52px] animate-rise items-center justify-center rounded-full bg-gold px-[22px] text-[#0a0a0a] shadow-[0_8px_12px_rgba(0,0,0,0.5)] active:opacity-80"
            >
              {isSettled(tab) ? "Receipt" : `${formatNaira(Math.max(0, tab.balanceKobo))}${openTab?.billRequested ? " left" : ""} • Bill`}
            </button>
          )}
        </div>
      )}

      <Sheet open={joinToCall} onClose={() => setJoinToCall(false)} label="Join the table">
        <div className="pt-[20px]">
          <JoinForm
            token={token}
            tableNumber={table.number}
            scanId={scanId}
            actionLabel="Join and call waiter"
            onJoined={() => {
              setJoinToCall(false);
              router.refresh();
              doHelp();
            }}
          />
        </div>
      </Sheet>

      <ConfirmSheet
        open={calling}
        onClose={() => setCalling(false)}
        title="Call your waiter?"
        body={`${waiter ?? "Your waiter"} will come to table ${table.number}.`}
        actions={[
          { label: waiter ? `Call ${waiter}` : "Call waiter", variant: "primary", disabled: helpPending, onClick: callNow },
          { label: "Close", variant: "secondary", onClick: () => setCalling(false) },
        ]}
      />

      {notice && (
        <div className="pointer-events-none fixed inset-x-0 top-[84px] z-[70] mx-auto w-full max-w-[30rem] px-[16px] tab:top-[93px] tab:max-w-[640px] tab:px-[28px]">
          {notice.kind === "text" ? (
            <div role="status" className="animate-rise rounded-[14px] border border-line bg-raised px-[16px] py-[14px] text-[14px] font-semibold leading-[20.3px] text-fg shadow-[0_8px_12px_rgba(0,0,0,0.5)]">
              {notice.message}
            </div>
          ) : (
            <div role="status" className="pointer-events-auto flex animate-rise items-center gap-[12px] rounded-[14px] bg-[#12291c] px-[16px] py-[14px] shadow-[0_8px_12px_rgba(0,0,0,0.5)]">
              <span className="flex size-[32px] shrink-0 items-center justify-center rounded-full bg-[#7fd3a0] text-[#12291c]">
                <IconCheck className="size-[16px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold leading-[20.3px] text-[#7fd3a0]">{notice.title}</p>
                <p className="text-[13px] leading-[18.85px] text-[#e8e4da]">{notice.kind === "called" ? notice.sub : "Drinks are with the bar, food with the kitchen."}</p>
              </div>
              {notice.kind === "confirmed" && tab && (
                <Btn
                  variant="primary"
                  size="xs"
                  className="px-[14px]"
                  onClick={() => {
                    setNotice(null);
                    go("bill");
                  }}
                >
                  View bill
                </Btn>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** VIP and Book (not open yet), as the v2 Figma: the title row, then a card with Coming soon, a serif line and the copy. */
function ComingSoon({ title, heading, onBack, children }: { title: string; heading: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <Page>
      <TitleRow title={title} onBack={onBack} />
      <Card className="mt-[20px] flex flex-col items-center px-[24px] pb-[28px] pt-[28px] text-center">
        <Pill tone="gold" dot={false}>
          Coming soon
        </Pill>
        <h2 className="pt-[16px] font-display text-[28px] leading-[1.15] tracking-[-0.01em] text-fg">{heading}</h2>
        <p className="pt-[10px] text-[14px] leading-[20.3px] text-muted">{children}</p>
      </Card>
    </Page>
  );
}
