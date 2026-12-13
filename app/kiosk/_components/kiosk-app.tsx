"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Sheet } from "@/components/ui/sheet";
import { DrinkBuilder } from "@/components/ordering/drink-builder";
import { ItemDetail } from "@/components/ordering/item-detail";
import { useCart } from "@/components/ordering/use-cart";
import { useLive } from "@/lib/realtime/use-live";
import type { Menu, MenuItem } from "@/lib/types";
import type { PlacedKioskOrder } from "../actions";
import { CartBar, KioskHeader } from "./chrome";
import { CartScreen } from "./cart-screen";
import { CheckoutScreen } from "./checkout-screen";
import { DoneScreen } from "./done-screen";
import { HomeScreen } from "./home-screen";
import { MenuScreen } from "./menu-screen";
import { PaymentScreen } from "./payment-screen";
import { SoonScreen } from "./soon-screen";
import { VipScreen } from "./vip-screen";
import { useIdle } from "./use-idle";
import type { KioskOrderView } from "@/lib/data/kiosk";

export type Screen =
  | { name: "home" }
  | { name: "menu"; category?: string }
  | { name: "builder" }
  | { name: "cart" }
  | { name: "checkout" }
  | { name: "payment"; order: PlacedKioskOrder; guestName: string }
  | { name: "done"; view: KioskOrderView; guestName: string }
  | { name: "vip" }
  | { name: "soon"; what: "experience" | "store" };

type Props = { menu: Menu; tables: number[]; simulator: boolean };

/**
 * K-01…K-10: the express-ordering kiosk. One screen at a time, no page loads between steps.
 * Home resets after 60 s idle; the payment screen holds instead (it has its own 5-minute timer).
 */
export function KioskApp({ menu, tables, simulator }: Props) {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [detail, setDetail] = useState<{ item: MenuItem; featured?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const cart = useCart();
  const { online } = useLive(["menu"]);

  const reset = useCallback(() => {
    cart.clear();
    setDetail(null);
    setScreen({ name: "home" });
  }, [cart]);

  const holding = screen.name === "payment" || screen.name === "done";
  const idleLeft = useIdle({ timeoutMs: 60_000, warnMs: 15_000, enabled: !holding && (screen.name !== "home" || cart.count > 0), onIdle: reset });

  const flash = (message: string) => {
    setToast(message);
    setTimeout(() => setToast((t) => (t === message ? null : t)), 1600);
  };

  const quickAdd = (item: MenuItem, quantity = 1, notes?: string) => {
    cart.add({ menuItemId: item.id, name: item.name, unitPriceKobo: item.priceKobo, quantity, notes, photo: item.photo });
    flash(`${quantity} × ${item.name} added`);
  };

  const go = (next: Screen) => {
    setDetail(null);
    setScreen(next);
    document.getElementById("kiosk-scroll")?.scrollTo({ top: 0 });
  };

  const showCartBar = cart.count > 0 && ["home", "menu", "builder", "vip"].includes(screen.name);

  return (
    <>
      <ConnectionBanner online={online} />
      {screen.name !== "home" && screen.name !== "done" && screen.name !== "payment" && (
        <KioskHeader
          title={titles[screen.name]}
          onBack={() => go(screen.name === "checkout" ? { name: "cart" } : screen.name === "cart" ? { name: "menu" } : { name: "home" })}
          onHome={() => go({ name: "home" })}
          onStartOver={cart.count > 0 ? reset : undefined}
        />
      )}

      <main id="kiosk-scroll" className="relative flex-1 overflow-y-auto overscroll-contain no-scrollbar">
        {screen.name === "home" && (
          <HomeScreen
            featured={menu.featured}
            onOrder={() => go({ name: "menu" })}
            onBuild={() => go({ name: "builder" })}
            onVip={() => go({ name: "vip" })}
            onSoon={(what) => go({ name: "soon", what })}
            onFeatured={() => menu.featured && setDetail({ item: menu.featured.item, featured: menu.featured.headline })}
            onAddFeatured={() => menu.featured && quickAdd(menu.featured.item)}
          />
        )}
        {screen.name === "menu" && (
          <MenuScreen
            menu={menu}
            initialCategory={screen.category}
            onOpen={(item) => setDetail({ item })}
            onAdd={(item) => quickAdd(item)}
            onBuild={() => go({ name: "builder" })}
          />
        )}
        <div className={screen.name === "home" || screen.name === "menu" ? "contents" : "mx-auto h-full w-full landscape:max-w-[68rem]"}>
        {screen.name === "builder" && (
          <div className="px-10 pb-40 pt-6">
            <p className="mb-8 max-w-[34rem] text-xl text-muted">Pick a base, add flavours and extras. Watch your glass fill up.</p>
            <DrinkBuilder
              layout="kiosk"
              options={menu.drinkOptions}
              rules={menu.rules}
              onAdd={(line) => {
                cart.add(line);
                flash(`${line.name} added`);
              }}
            />
          </div>
        )}
        {screen.name === "cart" && <CartScreen cart={cart} onContinue={() => go({ name: "checkout" })} onAddMore={() => go({ name: "menu" })} />}
        {screen.name === "checkout" && (
          <CheckoutScreen
            cart={cart}
            tables={tables}
            onPlaced={(order, guestName, payAtBarView) => {
              if (payAtBarView) {
                cart.clear();
                go({ name: "done", view: payAtBarView, guestName });
              } else {
                go({ name: "payment", order, guestName });
              }
            }}
          />
        )}
        {screen.name === "payment" && (
          <PaymentScreen
            order={screen.order}
            simulator={simulator}
            onDone={(view) => {
              cart.clear();
              go({ name: "done", view, guestName: screen.guestName });
            }}
            onCancelled={reset}
          />
        )}
        {screen.name === "done" && <DoneScreen view={screen.view} guestName={screen.guestName} onFinish={reset} />}
        {screen.name === "vip" && <VipScreen />}
        {screen.name === "soon" && <SoonScreen what={screen.what} onBack={() => go({ name: "home" })} onOrder={() => go({ name: "menu" })} />}
        </div>
      </main>

      {showCartBar && <CartBar count={cart.count} totalKobo={cart.totalKobo} onOpen={() => go({ name: "cart" })} />}

      <Sheet open={Boolean(detail)} onClose={() => setDetail(null)} label={detail?.item.name} className="landscape:m-auto landscape:max-w-[64rem] landscape:overflow-hidden landscape:rounded-lg landscape:border">
        {detail && (
          <ItemDetail
            size="kiosk"
            item={detail.item}
            featuredHeadline={detail.featured}
            onAdd={(qty) => {
              quickAdd(detail.item, qty);
              setDetail(null);
            }}
          />
        )}
      </Sheet>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-8 z-[70] flex justify-center">
          <div className="animate-rise rounded-xl bg-raised px-6 py-3 text-lg font-medium text-fg shadow-xl shadow-black/60 ring-1 ring-gold/40">{toast}</div>
        </div>
      )}

      {idleLeft !== null && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-10">
          <div className="w-full max-w-[30rem] animate-rise rounded-lg border border-line bg-surface p-10 text-center">
            <div className="text-3xl font-semibold tracking-tight">Still there?</div>
            <p className="mt-3 text-lg text-muted">
              We&apos;ll start over in <span className="tnum font-semibold text-fg">{idleLeft}s</span> so the next guest can order.
            </p>
            <Button size="xl" block className="mt-8">
              I&apos;m still here
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

const titles: Record<Screen["name"], string> = {
  home: "",
  menu: "Menu",
  builder: "Create Your Drink",
  cart: "Your order",
  checkout: "Almost done",
  payment: "Payment",
  done: "",
  vip: "VIP Membership",
  soon: "Coming soon",
};
