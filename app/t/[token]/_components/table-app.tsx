"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Photo } from "@/components/ui/photo";
import { cartToOrderLines, useCart } from "@/components/ordering/use-cart";
import type { TableInfo, TabView } from "@/lib/data/table";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { useLive } from "@/lib/realtime/use-live";
import type { CartLine, Menu, MenuItem } from "@/lib/types";
import { askForHelp, recordScan, sendTableOrder, startTab } from "../actions";
import { BillSheet } from "./bill-sheet";
import { TableBuilder } from "./builder";
import { CartSheet } from "./cart-sheet";
import { DrinkSheet } from "./drink-sheet";
import { Home } from "./home";
import { JoinSheet } from "./join-sheet";
import { MenuView } from "./menu";
import { PaySummary } from "./pay-summary";
import { Receipt } from "./receipt";
import { Chevron, ConfirmSheet, TableHeader, TableSheet, TButton, TitleRow } from "./ui";

type Screen = "home" | "menu" | "builder" | "vip" | "book" | "waiting" | "rejected" | "pay" | "receipt";
type Overlay = { kind: "item"; item: MenuItem; featured?: string } | { kind: "cart" } | { kind: "join"; then: "send" | "help" | "bill" } | { kind: "bill" } | null;
type Notice = (({ kind: "confirmed"; title: string } | { kind: "called"; title: string; sub: string } | { kind: "text"; message: string }) & { ms?: number }) | null;

/** Everything on the tab is paid: the receipt page takes over from the bill. */
const isSettled = (t: TabView | null) => Boolean(t && (t.status === "closed" || (t.balanceKobo <= 0 && t.paidKobo > 0)));

// One scan row per page open, even with React's double effects in development.
const scanned = new Map<string, Promise<string | null>>();

type Props = { token: string; table: TableInfo; menu: Menu; tab: TabView | null };

/** T-01…T-09: the guest's phone at a table, as the Figma. Browse freely; name and phone are asked for once, at the first send. */
export function TableApp({ token, table, menu, tab }: Props) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>("home");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [calling, setCalling] = useState(false);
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

  const go = (next: Screen) => setScreen(next);
  // A new page starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  // The waiter confirmed or turned down the order we're watching (checked whenever the tab refreshes).
  const [seenTab, setSeenTab] = useState(tab);
  if (tab !== seenTab) {
    setSeenTab(tab);
    // Paid while the guest watches (the last POS payment): the receipt page opens by itself.
    if (isSettled(tab) && !isSettled(seenTab) && seenTab?.tabId === tab?.tabId) {
      setOverlay(null);
      setScreen("receipt");
    }
    const order = watchId ? tab?.orders.find((o) => o.id === watchId) : undefined;
    if (order && order.status !== "awaiting_confirmation") {
      setWatchId(null);
      if (order.status === "rejected") {
        setRejectedReason(order.rejectedReason);
        setOverlay(null);
        setScreen("rejected");
      } else {
        if (order.status === "sent" || order.status === "completed") show({ kind: "confirmed", title: "Order confirmed" }, 6000);
        if (screen === "waiting") setScreen("menu");
      }
    }
  }

  const quickAdd = (item: MenuItem, quantity = 1, notes?: string) => {
    cart.add({ menuItemId: item.id, name: item.name, unitPriceKobo: item.priceKobo, quantity, notes, photo: item.photo });
    flash(`${quantity} × ${item.name} added`, 1600);
  };

  const plainLine = (item: MenuItem) => cart.lines.find((l) => l.menuItemId === item.id && !l.notes);

  const send = () => {
    // A guest who has joined before (even if their last tab just closed) goes straight to the server, which finds
    // their open tab; the screen may not have refreshed yet after "Start a new order". Only a new guest joins first.
    if (!tab) {
      setOverlay({ kind: "join", then: "send" });
      return;
    }
    doSend();
  };

  const doSend = () => {
    setSendError(null);
    startSend(async () => {
      const lines = cart.lines;
      const res = await sendTableOrder({ token, lines: cartToOrderLines(lines) });
      if (!res.ok) {
        if (res.code === "guest_not_on_tab") {
          setOverlay({ kind: "join", then: "send" });
          return;
        }
        setSendError(res.message);
        setOverlay({ kind: "cart" });
        return;
      }
      setLastSent(lines);
      cart.clear();
      setOverlay(null);
      router.refresh();
      if (res.data.status === "awaiting_confirmation") {
        setWatchId(res.data.orderId);
        go("waiting");
      } else show({ kind: "confirmed", title: `Order #${res.data.orderNumber} sent` }, 6000);
    });
  };

  const callNow = () => {
    setCalling(false);
    if (!openTab) {
      setOverlay({ kind: "join", then: "help" });
      return;
    }
    doHelp();
  };

  const doHelp = async () => {
    const res = await askForHelp(token);
    if (res.ok) {
      show({ kind: "called", title: `${waiter ?? "Your waiter"} has been called`, sub: `They’re on their way to Table ${table.number}.` }, 4000);
      router.refresh();
    } else flash(res.message, 3000);
  };

  const afterJoin = () => {
    const then = overlay?.kind === "join" ? overlay.then : null;
    router.refresh();
    if (then === "send") doSend();
    else if (then === "help") {
      setOverlay(null);
      doHelp();
    } else if (then === "bill") setOverlay({ kind: "bill" });
    else setOverlay(null);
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
      go("menu");
    });
  };

  const editRejected = () => {
    for (const { key, ...rest } of lastSent) if (key) cart.add(rest);
    go("menu");
    if (lastSent.length) setOverlay({ kind: "cart" });
  };

  const header = (
    <TableHeader
      tableNumber={table.number}
      home={screen === "home"}
      onHome={() => {
        setOverlay(null);
        if (screen === "home") window.scrollTo({ top: 0, behavior: "smooth" });
        else go("home");
      }}
      onCallWaiter={() => setCalling(true)}
      helpPending={Boolean(openTab?.helpPending)}
    />
  );

  const watched = tab?.orders.find((o) => o.id === watchId);
  const waitingLines = lastSent.length
    ? lastSent.map((l) => ({ id: l.key, name: l.name, photo: l.photo ?? null, quantity: l.quantity }))
    : (watched?.lines ?? []).map((l) => ({ id: l.id, name: l.name, photo: l.photo, quantity: l.quantity }));
  const onPage = screen !== "waiting" && screen !== "rejected" && screen !== "pay" && screen !== "receipt";
  const showCartBar = onPage && cart.count > 0 && !overlay;
  const showPill = Boolean(tab) && onPage && !overlay;

  return (
    <>
      <ConnectionBanner online={online} />
      {header}

      {screen === "home" && (
        <Home
          tableNumber={table.number}
          guestName={tab?.me.name ?? null}
          featured={menu.featured}
          onMenu={() => go("menu")}
          onBuild={() => go("builder")}
          onBook={() => go("book")}
          onVip={() => go("vip")}
          onFeatured={() => menu.featured && setOverlay({ kind: "item", item: menu.featured.item, featured: menu.featured.headline })}
          onAddFeatured={() => menu.featured && quickAdd(menu.featured.item)}
        />
      )}
      {screen === "menu" && (
        <MenuView
          menu={menu}
          onBack={() => go("home")}
          onOpen={(item) => setOverlay({ kind: "item", item })}
          onBuild={() => go("builder")}
          quantityOf={(item) => plainLine(item)?.quantity ?? 0}
          onSetQuantity={(item, q) => {
            const line = plainLine(item);
            if (line) cart.setQuantity(line.key, Math.min(50, q));
            else if (q > 0) cart.add({ menuItemId: item.id, name: item.name, unitPriceKobo: item.priceKobo, quantity: 1, photo: item.photo });
          }}
        />
      )}
      {screen === "builder" && (
        <TableBuilder
          options={menu.drinkOptions}
          rules={menu.rules}
          onBack={() => go("home")}
          onAdd={(line) => {
            cart.add(line);
            flash(`${line.name} added`, 1600);
          }}
        />
      )}
      {screen === "vip" && (
        <ComingSoon title="VIP Membership" onBack={() => go("home")}>
          Earn points every visit and unlock more of the lounge. Membership opens soon; ask any of our team about it.
        </ComingSoon>
      )}
      {screen === "book" && (
        <ComingSoon title="Book The Lounge" onBack={() => go("home")}>
          Private tastings, birthdays and celebrations, booked from your phone. For now, ask any of our team.
        </ComingSoon>
      )}
      {screen === "pay" && openTab && (
        <PaySummary
          token={token}
          tableNumber={table.number}
          tab={openTab}
          waiter={waiter}
          onBack={() => {
            go("menu");
            setOverlay({ kind: "bill" });
          }}
          onRequested={() => {
            router.refresh();
            go("menu");
            setOverlay({ kind: "bill" });
          }}
        />
      )}
      {screen === "receipt" && tab && isSettled(tab) && <Receipt tableNumber={table.number} tab={tab} onNewOrder={newOrder} pending={starting} />}

      {screen === "waiting" && (
        <Centered subClassName="tab:mt-[26.8px]" title="Waiting for confirmation" sub={`Your order has been sent to the waiter. ${waiter ?? "Your waiter"} will confirm it before it’s made.`}>
          <ul className="mt-[27px] flex w-[323px] max-w-full flex-col gap-[10px] tab:mt-[41px] tab:w-[573px] tab:gap-[20px]">
            {waitingLines.map((l) => (
              <li key={l.id} className="relative h-[78px] rounded-[10px] bg-card ring-1 ring-inset ring-gold-line tab:h-[116px] tab:rounded-[20px]">
                <Photo photo={l.photo} name={l.name} width={160} className="absolute left-[15px] top-[14px] size-[50px] rounded-[5px] tab:left-[22px] tab:top-[21px] tab:size-[70px] tab:rounded-[10px]" />
                <span className="trim absolute left-[78.5px] right-[100px] top-[24px] truncate-trim text-left font-jakarta text-[12px] font-semibold text-white tab:left-[117px] tab:right-[185px] tab:top-[30px] tab:text-[24px]">{l.name}</span>
                <span className="trim absolute left-[78.5px] top-[48px] font-jakarta text-[10px] text-white/50 tab:left-[121px] tab:top-[68px] tab:text-[20px]">x{l.quantity}</span>
                <span className="absolute right-[15px] top-[25px] flex h-[28px] w-[75px] items-center justify-center rounded-[5px] bg-field font-jakarta text-[10px] text-white/80 tab:right-[27px] tab:top-[33px] tab:h-[46px] tab:w-[138px] tab:rounded-[10px] tab:text-[20px]">
                  <span className="trim">Waiting</span>
                </span>
              </li>
            ))}
          </ul>
          <TButton className="mt-[23px] h-[28px] w-[84px] tab:mt-[31px] tab:h-[46px] tab:w-[175px]" onClick={() => go("menu")}>
            Back to menu
          </TButton>
        </Centered>
      )}

      {screen === "rejected" && (
        <Centered
          subClassName="tab:mt-[24.8px]"
          title="We couldn’t take that order"
          sub={
            rejectedReason
              ? `${waiter ?? "Your waiter"} says: “${rejectedReason.trim().replace(/[.!]+$/, "")}.” Nothing was added to your bill.`
              : `${waiter ?? "Your waiter"} couldn’t take it. Nothing was added to your bill.`
          }
        >
          <div className="mt-[20px] flex gap-[19px] tab:mt-[36px] tab:gap-[32px]">
            <TButton className="h-[28px] w-[80px] tab:h-[46px] tab:w-[140px]" onClick={editRejected}>
              Edit order
            </TButton>
            <TButton tone="card" className="h-[28px] w-[80px] tab:h-[46px] tab:w-[140px]" onClick={() => setCalling(true)}>
              Call waiter
            </TButton>
          </div>
        </Centered>
      )}

      {/* The cart bar, and the live bill as a gold pill bottom right on every page (T-04). */}
      {showPill && tab && (
        <button
          type="button"
          onClick={() => (isSettled(tab) ? go("receipt") : setOverlay({ kind: "bill" }))}
          aria-label={isSettled(tab) ? "Open your receipt" : tab.type === "shared" ? "Open the table's live bill" : "Open your live bill"}
          className="fixed bottom-[calc(var(--b)+env(safe-area-inset-bottom))] right-[max(21px,calc(50vw-240px+21px))] z-40 flex h-[28px] min-w-[78px] animate-rise items-center justify-center gap-[5px] rounded-[5px] bg-gold px-[4px] font-jakarta text-[10px] text-[#0a0a0a] after:absolute after:-inset-2 active:opacity-80 tab:bottom-[calc(var(--tb)+env(safe-area-inset-bottom))] tab:right-[max(67px,calc(50vw-417px+67px))] tab:h-[46px] tab:min-w-[167px] tab:gap-[10px] tab:rounded-[10px] tab:px-[14px] tab:text-[20px] tab:after:-inset-0"
          style={{ "--b": `${showCartBar ? 91 : 31}px`, "--tb": `${showCartBar ? 150 : 48}px` } as React.CSSProperties}
        >
          {isSettled(tab) ? (
            <span className="trim">Receipt</span>
          ) : (
            <>
              <span className="trim">{formatNaira(Math.max(0, tab.balanceKobo))}</span>
              <span className="size-[2px] rounded-full bg-[#0a0a0a] tab:size-[4px]" />
              <span className="trim">{openTab?.billRequested ? "Paying" : "Bill"}</span>
            </>
          )}
        </button>
      )}
      {showCartBar && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[30rem] pb-[max(42px,calc(env(safe-area-inset-bottom)+16px))] pl-[22px] pr-[21px] tab:max-w-[834px] tab:pb-[max(50px,calc(env(safe-area-inset-bottom)+20px))] tab:pl-[54px] tab:pr-[51px]">
          <div role="region" aria-label="Your order so far" className="pointer-events-auto relative flex h-[39px] animate-rise items-center rounded-[5px] bg-gold tab:h-[85px] tab:rounded-[10px]">
            <Photo photo={cart.lines[0]?.photo ?? null} name={cart.lines[0]?.name ?? "Order"} width={60} className="absolute left-[11px] top-[9.5px] size-[20px] rounded-[2px] tab:left-[27px] tab:top-[17px] tab:size-[50px] tab:rounded-[5px]" />
            <span className="trim absolute left-[41px] top-[10px] font-jakarta text-[8px] font-semibold text-black/70 tab:left-[104px] tab:top-[17px] tab:text-[16px]">
              {cart.count} {cart.count === 1 ? "item" : "items"}
            </span>
            <span className="trim absolute left-[41px] top-[21px] font-jakarta text-[12px] font-semibold text-[#0a0a0a] tab:left-[104px] tab:top-[45px] tab:text-[30px]">{formatNaira(cart.totalKobo)}</span>
            <button
              type="button"
              onClick={() => setOverlay({ kind: "cart" })}
              className="relative ml-auto mr-[12px] flex h-[28px] w-[106px] items-center justify-center gap-[13px] rounded-[5px] bg-card font-jakarta text-[10px] font-medium text-white/80 ring-1 ring-inset ring-gold-line after:absolute after:-inset-y-2 after:-inset-x-1 active:opacity-80 tab:mr-[17px] tab:h-[46px] tab:w-[193px] tab:gap-[20px] tab:rounded-[10px] tab:text-[20px] tab:after:-inset-0"
            >
              <span className="trim">View order</span>
              <Chevron className="size-[13px] tab:size-[23px]" />
            </button>
          </div>
        </div>
      )}

      <TableSheet open={overlay?.kind === "item"} onClose={() => setOverlay(null)} label={overlay?.kind === "item" ? overlay.item.name : undefined} edge={false}>
        {overlay?.kind === "item" && (
          <DrinkSheet
            item={overlay.item}
            featuredHeadline={overlay.featured}
            onAdd={(qty, notes) => {
              quickAdd(overlay.item, qty, notes);
              setOverlay(null);
            }}
          />
        )}
      </TableSheet>
      <TableSheet open={overlay?.kind === "cart"} onClose={() => setOverlay(null)} label="Your order">
        <CartSheet
          cart={cart}
          firstOrder={!openTab || openTab.orders.every((o) => o.status === "rejected" || o.status === "cancelled")}
          waiting={Boolean(openTab?.awaitingConfirmation)}
          sending={sending}
          error={sendError}
          onSend={send}
          onAddMore={() => {
            setOverlay(null);
            go("menu");
          }}
        />
      </TableSheet>
      <TableSheet open={overlay?.kind === "join"} onClose={() => setOverlay(null)} label="Join the table">
        {overlay?.kind === "join" && (
          <JoinSheet
            token={token}
            tableNumber={table.number}
            scanId={scanId}
            actionLabel={overlay.then === "send" ? "Join and send order" : overlay.then === "help" ? "Join and call waiter" : "Join"}
            onJoined={afterJoin}
          />
        )}
      </TableSheet>
      <TableSheet open={overlay?.kind === "bill" && Boolean(tab)} onClose={() => setOverlay(null)} label={tab?.type === "shared" ? "Table's bill" : "Your bill"}>
        {tab && (
          <BillSheet
            token={token}
            tableNumber={table.number}
            tab={tab}
            waiter={waiter}
            onPay={() => {
              setOverlay(null);
              go("pay");
            }}
            onHelp={() => setCalling(true)}
            onHelpNow={doHelp}
            onChanged={() => router.refresh()}
            onOrderMore={() => {
              setOverlay(null);
              go("menu");
            }}
          />
        )}
      </TableSheet>

      <ConfirmSheet
        open={calling}
        onClose={() => setCalling(false)}
        title="Call your waiter?"
        body={`${waiter ?? "Your waiter"} will come to table ${table.number}`}
        actions={[
          { label: waiter ? `Call ${waiter}` : "Call waiter", tone: "gold", disabled: Boolean(openTab?.helpPending), onClick: callNow },
          { label: "Close", tone: "outline", onClick: () => setCalling(false) },
        ]}
      />

      {notice && (
        <div className="pointer-events-none fixed inset-x-0 top-[80px] z-[70] mx-auto flex w-full max-w-[30rem] justify-end pr-[15px] tab:top-[123px] tab:max-w-[834px] tab:pr-[40px]">
          {notice.kind === "confirmed" ? (
            // The whole toast opens the bill; "View bill" is drawn on it as in the Figma.
            <button
              type="button"
              role="status"
              disabled={!tab}
              onClick={() => {
                setNotice(null);
                setOverlay({ kind: "bill" });
              }}
              className="pointer-events-auto relative h-[44px] w-[250px] animate-rise rounded-[5px] bg-card text-left ring-1 ring-inset ring-confirm active:opacity-85 tab:h-[88px] tab:w-[490px] tab:rounded-[10px]"
            >
              <span className="trim absolute left-[11px] top-[8px] font-jakarta text-[10px] font-medium text-white tab:left-[16px] tab:top-[24px] tab:text-[20px]">{notice.title}</span>
              <span className="trim absolute left-[11px] top-[27px] font-jakarta text-[8px] text-white/80 tab:left-[16px] tab:top-[54px] tab:text-[15px]">Drinks are with the bar, food with the kitchen.</span>
              {tab && (
                <span className="absolute right-[6px] top-[13px] flex h-[16px] w-[57px] items-center justify-center rounded-[3px] bg-gold font-jakarta text-[10px] font-medium text-[#0a0a0a] tab:right-[18px] tab:top-[26px] tab:h-[36px] tab:w-[120px] tab:rounded-[10px] tab:text-[20px]">
                  <span className="trim">View bill</span>
                </span>
              )}
            </button>
          ) : notice.kind === "called" ? (
            <div role="status" className="relative h-[44px] w-[250px] animate-rise rounded-[5px] bg-card ring-1 ring-inset ring-confirm tab:h-[88px] tab:w-[490px] tab:rounded-[10px]">
              <span className="trim absolute left-[15px] top-[11px] font-jakarta text-[10px] font-medium text-white tab:left-[26px] tab:top-[24px] tab:text-[20px]">{notice.title}</span>
              <span className="trim absolute left-[15px] top-[28px] font-jakarta text-[8px] text-white/80 tab:left-[26px] tab:top-[54px] tab:text-[15px]">{notice.sub}</span>
            </div>
          ) : (
            <div role="status" className="flex min-h-[44px] w-[250px] animate-rise items-center rounded-[5px] bg-card px-[11px] py-[10px] ring-1 ring-inset ring-gold-line tab:min-h-[88px] tab:w-[490px] tab:rounded-[10px] tab:px-[16px] tab:py-[20px]">
              <p className="font-jakarta text-[10px] leading-[14px] text-white tab:text-[20px] tab:leading-[25px]">{notice.message}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** VIP and Book (not open yet): the back square and serif title under the header, Coming soon, then a line of text. */
function ComingSoon({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <div className="pb-[140px] pt-[30px] tab:pb-[220px] tab:pt-[55px]">
      <TitleRow title={title} onBack={onBack} />
      <div className="pl-[22px] pr-[21px] pt-[30px] tab:pl-[54px] tab:pr-[50px] tab:pt-[50px]">
        <span className="inline-flex h-[28px] items-center rounded-[5px] bg-card px-[11px] font-jakarta text-[10px] font-medium text-gold ring-1 ring-inset ring-gold-line tab:h-[46px] tab:rounded-[10px] tab:px-[19px] tab:text-[20px]">
          <span className="trim">Coming soon</span>
        </span>
        <p className="trim mt-[16px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[30px] tab:max-w-[560px] tab:text-[20px] tab:leading-[25px]">{children}</p>
      </div>
    </div>
  );
}

/** Waiting and rejected pages: a centred serif title, a line of text, then the page's own content. */
function Centered({ title, sub, subClassName, children }: { title: string; sub: string; subClassName?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-[22px] pb-[60px] pt-[219px] text-center tab:px-[40px] tab:pb-[100px] tab:pt-[433px]">
      <h1 className="trim font-display text-[30px] leading-none text-white tab:text-[60px]">{title}</h1>
      <p className={cn("trim mt-[12px] max-w-[340px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:max-w-[740px] tab:text-[20px] tab:leading-[25px]", subClassName)}>{sub}</p>
      {children}
    </div>
  );
}
