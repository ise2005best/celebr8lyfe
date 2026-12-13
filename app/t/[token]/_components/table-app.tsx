"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Sheet } from "@/components/ui/sheet";
import { DrinkBuilder } from "@/components/ordering/drink-builder";
import { ItemDetail } from "@/components/ordering/item-detail";
import { Membership } from "@/components/ordering/membership";
import { cartToOrderLines, useCart } from "@/components/ordering/use-cart";
import type { TableInfo, TabView } from "@/lib/data/table";
import { formatNaira } from "@/lib/money";
import { useLive } from "@/lib/realtime/use-live";
import { cn } from "@/lib/cn";
import type { Menu, MenuItem } from "@/lib/types";
import { askForHelp, recordScan, sendTableOrder } from "../actions";
import { BillSheet } from "./bill-sheet";
import { CartSheet } from "./cart-sheet";
import { Home } from "./home";
import { JoinSheet } from "./join-sheet";
import { MenuView } from "./menu";
import { Wordmark } from "@/components/ui/wordmark";
import { BackButton } from "./back-button";

type Screen = "home" | "menu" | "builder" | "vip" | "book";
type Overlay = { kind: "item"; item: MenuItem; featured?: string } | { kind: "cart" } | { kind: "join"; then: "send" | "help" | "bill" } | { kind: "bill" } | null;

// One scan row per page open, even with React's double effects in development.
const scanned = new Map<string, Promise<string | null>>();

type Props = { token: string; table: TableInfo; menu: Menu; tab: TabView | null };

/** T-01…T-09: the guest's phone at a table. Browse freely; name and phone are asked for once, at the first send. */
export function TableApp({ token, table, menu, tab }: Props) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>("home");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const cart = useCart();

  const openTab = tab && tab.status === "open" ? tab : null;
  const { online } = useLive(["menu", `table:${table.id}`, ...(tab ? [`tab:${tab.tabId}`] : [])], { pollMs: 15_000 });

  useEffect(() => {
    if (!scanned.has(token)) scanned.set(token, recordScan(token).then((r) => (r.ok ? r.data : null)));
    scanned.get(token)!.then(setScanId);
  }, [token]);

  const flash = (message: string, ms = 2200) => {
    setToast(message);
    setTimeout(() => setToast((t) => (t === message ? null : t)), ms);
  };

  const go = (next: Screen) => {
    setScreen(next);
    window.scrollTo({ top: 0 });
  };

  const quickAdd = (item: MenuItem, quantity = 1, notes?: string) => {
    cart.add({ menuItemId: item.id, name: item.name, unitPriceKobo: item.priceKobo, quantity, notes, photo: item.photo });
    flash(`${quantity} × ${item.name} added`, 1600);
  };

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
      const res = await sendTableOrder({ token, lines: cartToOrderLines(cart.lines) });
      if (!res.ok) {
        if (res.code === "guest_not_on_tab") {
          setOverlay({ kind: "join", then: "send" });
          return;
        }
        setSendError(res.message);
        setOverlay({ kind: "cart" });
        return;
      }
      cart.clear();
      setOverlay(null);
      router.refresh();
      flash(
        res.data.status === "awaiting_confirmation"
          ? `Order #${res.data.orderNumber} sent. Your waiter will confirm it.`
          : `Order #${res.data.orderNumber} sent to the bar and kitchen.`,
        3500,
      );
    });
  };

  const help = () => {
    if (!openTab) {
      setOverlay({ kind: "join", then: "help" });
      return;
    }
    doHelp();
  };

  const doHelp = async () => {
    const res = await askForHelp(token);
    if (res.ok) {
      flash("Your waiter is on the way.", 3000);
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

  const showCartBar = cart.count > 0 && overlay?.kind !== "cart";

  return (
    <>
      <ConnectionBanner online={online} />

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
          onHelp={help}
          helpPending={Boolean(openTab?.helpPending)}
        />
      )}
      {screen === "menu" && <MenuView menu={menu} onBack={() => go("home")} onHome={() => go("home")} onOpen={(item) => setOverlay({ kind: "item", item })} onAdd={(item) => quickAdd(item)} onBuild={() => go("builder")} />}
      {screen === "builder" && (
        <Page title="Create Your Drink" onBack={() => go("home")} onHome={() => go("home")}>
          <p className="mb-5 text-muted">Pick a base, add flavours and extras. Watch your glass fill up.</p>
          <DrinkBuilder
            options={menu.drinkOptions}
            rules={menu.rules}
            onAdd={(line) => {
              cart.add(line);
              flash(`${line.name} added`, 1600);
            }}
          />
        </Page>
      )}
      {screen === "vip" && (
        <Page title="VIP Membership" onBack={() => go("home")} onHome={() => go("home")}>
          <p className="mb-2 text-muted">Earn points every visit and unlock more of the lounge.</p>
          <div className="-mx-5">
            <Membership size="phone" />
          </div>
        </Page>
      )}
      {screen === "book" && (
        <Page title="Book the Lounge" onBack={() => go("home")} onHome={() => go("home")}>
          <span className="rounded-lg bg-gold-soft px-2.5 py-1 text-sm font-medium text-gold">Coming soon</span>
          <p className="mt-4 text-muted">Private tastings, birthdays and celebrations, booked from your phone. For now, ask any of our team.</p>
        </Page>
      )}

      {/* Order bar and the floating live bill. The bill sits bottom right on every page (T-04). */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[30rem] flex-col items-end gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {tab && overlay?.kind !== "bill" && (
          <button
            type="button"
            onClick={() => setOverlay({ kind: "bill" })}
            className={cn(
              "pointer-events-auto flex min-h-16 flex-col items-end justify-center rounded-xl px-4 text-right shadow-xl shadow-black/60 ring-1 active:opacity-80",
              openTab?.billRequested ? "bg-gold text-black ring-gold" : "bg-raised ring-gold/40",
            )}
            aria-label={tab.type === "shared" ? "Open the table's live bill" : "Open your live bill"}
          >
            <span className={cn("text-sm leading-tight", openTab?.billRequested ? "text-black/70" : "text-muted")}>{tab.status === "closed" ? "Receipt" : openTab?.billRequested ? "Paying" : tab.type === "shared" ? "Table's bill" : "Your bill"}</span>
            <span className={cn("tnum text-[20px] font-semibold leading-tight", !openTab?.billRequested && "text-gold")}>{formatNaira(tab.status === "closed" ? tab.paidKobo : Math.max(0, tab.balanceKobo))}</span>
          </button>
        )}
        {showCartBar && (
          <button
            type="button"
            onClick={() => setOverlay({ kind: "cart" })}
            className="pointer-events-auto flex min-h-14 w-full animate-rise items-center gap-3 rounded-xl bg-gold px-4 text-black shadow-xl shadow-black/60 active:opacity-80"
          >
            <span className="tnum flex h-8 min-w-8 items-center justify-center rounded-lg bg-black px-2 text-sm font-semibold text-gold">{cart.count}</span>
            <span className="flex-1 text-left font-semibold">View order</span>
            <span className="tnum font-semibold">{formatNaira(cart.totalKobo)}</span>
          </button>
        )}
      </div>

      <Sheet open={overlay?.kind === "item"} onClose={() => setOverlay(null)} label={overlay?.kind === "item" ? overlay.item.name : undefined}>
        {overlay?.kind === "item" && (
          <ItemDetail
            item={overlay.item}
            featuredHeadline={overlay.featured}
            allowNotes
            onAdd={(qty, notes) => {
              quickAdd(overlay.item, qty, notes);
              setOverlay(null);
            }}
          />
        )}
      </Sheet>
      <Sheet open={overlay?.kind === "cart"} onClose={() => setOverlay(null)} label="Your order">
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
      </Sheet>
      <Sheet open={overlay?.kind === "join"} onClose={() => setOverlay(null)} label="Join the table">
        {overlay?.kind === "join" && (
          <JoinSheet
            token={token}
            tableNumber={table.number}
            scanId={scanId}
            actionLabel={overlay.then === "send" ? "Join and send order" : overlay.then === "help" ? "Join and call waiter" : "Join"}
            onJoined={afterJoin}
          />
        )}
      </Sheet>
      <Sheet open={overlay?.kind === "bill" && Boolean(tab)} onClose={() => setOverlay(null)} label={tab?.type === "shared" ? "Table's bill" : "Your bill"}>
        {tab && (
          <BillSheet
            token={token}
            tableNumber={table.number}
            tab={tab}
            onHelp={help}
            onChanged={() => router.refresh()}
            onOrderMore={() => {
              setOverlay(null);
              go("menu");
            }}
          />
        )}
      </Sheet>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-[70] flex justify-center px-4">
          <div className="animate-rise rounded-xl bg-raised px-4 py-2.5 text-sm font-medium shadow-xl shadow-black/60 ring-1 ring-gold/40">{toast}</div>
        </div>
      )}
    </>
  );
}

function Page({ title, onBack, onHome, children }: { title: string; onBack: () => void; onHome: () => void; children: React.ReactNode }) {
  return (
    <div className="pb-40">
      <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur">
        <BackButton onClick={onBack} />
        <h1 className="font-display text-[1.7rem] leading-none tracking-[-0.01em]">{title}</h1>
        <Wordmark onClick={onHome} className="ml-auto text-base" />
      </div>
      <div className="px-5 pt-5">{children}</div>
    </div>
  );
}
