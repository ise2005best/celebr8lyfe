"use client";

import { useCallback, useState } from "react";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { useCart } from "@/components/ordering/use-cart";
import type { KioskOrderView } from "@/lib/data/kiosk";
import { useLive } from "@/lib/realtime/use-live";
import type { Menu, MenuItem } from "@/lib/types";
import type { PlacedKioskOrder } from "../actions";
import { BuilderScreen } from "./builder-screen";
import { CartBar, DialogTitle, KioskButton, KioskDialog, KioskHeader } from "./chrome";
import { CheckoutScreen } from "./checkout-screen";
import { DoneScreen } from "./done-screen";
import { HomeScreen } from "./home-screen";
import { ItemScreen } from "./item-screen";
import { MenuScreen } from "./menu-screen";
import { PaymentScreen } from "./payment-screen";
import { ExperienceScreen, VipScreen } from "./vip-screen";
import { useIdle } from "./use-idle";

type Back = { name: "home" } | { name: "menu" };

export type Screen =
  | { name: "home" }
  | { name: "menu" }
  | { name: "item"; item: MenuItem; featured?: string; back: Back }
  | { name: "builder"; back: Back }
  | { name: "checkout"; back: Back }
  | { name: "payment"; order: PlacedKioskOrder; guestName: string }
  | { name: "done"; view: KioskOrderView; guestName: string; viaPhone: boolean }
  | { name: "vip" }
  | { name: "experience" };

type Props = { menu: Menu; simulator: boolean };

/**
 * K-01…K-11, v2 (22 Dec): the express-ordering kiosk. One screen at a time, no page loads between steps:
 * home → menu (or a drink page, or Create Your Drink) → checkout (name only) → payment (bank transfer first) → paid.
 * Every kiosk order is collected at the bar. Home resets after 60 s idle; payment holds instead (its own 5-minute timer).
 */
export function KioskApp({ menu, simulator }: Props) {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [toast, setToast] = useState<string | null>(null);
  const cart = useCart();
  const { online } = useLive(["menu"]);

  const reset = useCallback(() => {
    cart.clear();
    setScreen({ name: "home" });
  }, [cart]);

  const holding = screen.name === "payment" || screen.name === "done";
  const idleLeft = useIdle({ timeoutMs: 60_000, warnMs: 15_000, enabled: !holding && (screen.name !== "home" || cart.count > 0), onIdle: reset });

  const flash = (message: string) => {
    setToast(message);
    setTimeout(() => setToast((t) => (t === message ? null : t)), 1600);
  };

  const quickAdd = (item: MenuItem, quantity = 1) => {
    cart.add({ menuItemId: item.id, name: item.name, unitPriceKobo: item.priceKobo, quantity, photo: item.photo });
    flash(`${quantity} × ${item.name} added`);
  };

  const go = (next: Screen) => setScreen(next);
  const from: Back = screen.name === "menu" ? { name: "menu" } : { name: "home" };
  const checkout = () => go({ name: "checkout", back: from });

  return (
    <>
      <ConnectionBanner online={online} />
      <KioskHeader onHome={screen.name === "payment" ? undefined : () => go({ name: "home" })} />

      {/* Each screen fills an absolutely placed column, so its height is definite in every browser (older iPad Safari
          doesn't resolve h-full inside a flex item, which let pages grow past the screen and stop scrolling). */}
      <main className="relative min-h-0 flex-1">
        <div className="absolute inset-0 flex flex-col">
          {screen.name === "home" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex min-h-0 flex-1 flex-col">
                <HomeScreen
                  featured={menu.featured}
                  bestSellers={menu.bestSellers}
                  onOrder={() => go({ name: "menu" })}
                  onBuild={() => go({ name: "builder", back: { name: "home" } })}
                  onVip={() => go({ name: "vip" })}
                  onExperience={() => go({ name: "experience" })}
                  onOpen={(item, featured) => go({ name: "item", item, featured, back: { name: "home" } })}
                  onAdd={(item) => quickAdd(item)}
                />
              </div>
              {cart.count > 0 ? (
                <CartBar count={cart.count} totalKobo={cart.totalKobo} onStartOver={reset} onCheckout={checkout} />
              ) : (
                <div className="shrink-0 px-[2.07rem] pb-[1.42rem] pt-[0.9rem] text-[0.9rem] text-faint">Card or transfer · no cash</div>
              )}
            </div>
          )}
          {screen.name === "menu" && (
            <MenuScreen
              menu={menu}
              cart={cart}
              onBack={() => go({ name: "home" })}
              onOpen={(item) => go({ name: "item", item, back: { name: "menu" } })}
              onAdd={(item) => quickAdd(item)}
              onBuild={() => go({ name: "builder", back: { name: "menu" } })}
              onStartOver={reset}
              onCheckout={checkout}
            />
          )}
          {screen.name === "item" && (
            <ItemScreen
              key={screen.item.id}
              item={screen.item}
              featuredHeadline={screen.featured}
              onBack={() => go(screen.back)}
              onAdd={(qty) => {
                quickAdd(screen.item, qty);
                go(screen.back);
              }}
            />
          )}
          {screen.name === "builder" && (
            <BuilderScreen
              options={menu.drinkOptions}
              rules={menu.rules}
              onBack={() => go(screen.back)}
              onAdd={(line) => {
                cart.add(line);
                flash(`${line.name} added`);
                go({ name: "menu" });
              }}
            />
          )}
          {screen.name === "checkout" && (
            <CheckoutScreen cart={cart} menu={menu} onBack={() => go(screen.back)} onPlaced={(order, guestName) => go({ name: "payment", order, guestName })} />
          )}
          {screen.name === "payment" && (
            <PaymentScreen
              order={screen.order}
              simulator={simulator}
              onDone={(view, viaPhone) => {
                cart.clear();
                go({ name: "done", view, guestName: screen.guestName, viaPhone });
              }}
              onBack={() => go({ name: "checkout", back: { name: "menu" } })}
              onCancelled={reset}
            />
          )}
          {screen.name === "done" && <DoneScreen view={screen.view} guestName={screen.guestName} viaPhone={screen.viaPhone} onFinish={reset} />}
          {screen.name === "vip" && <VipScreen onBack={() => go({ name: "home" })} />}
          {screen.name === "experience" && <ExperienceScreen onBack={() => go({ name: "home" })} />}
        </div>
      </main>

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[7.5rem] z-[70] flex justify-center">
          <div className="animate-rise rounded-[0.69rem] bg-raised px-[1.2rem] py-[0.6rem] text-[1.03rem] font-semibold text-fg shadow-xl shadow-black/60 ring-1 ring-gold/40">{toast}</div>
        </div>
      )}

      {idleLeft !== null && (
        <KioskDialog label="Still there?">
          <div className="text-center">
            <div className="tnum font-display text-[4.65rem] leading-none text-gold">{idleLeft}</div>
            <DialogTitle>Still there?</DialogTitle>
            <p className="text-[1.08rem] text-muted">
              Your order clears in {idleLeft} {idleLeft === 1 ? "second" : "seconds"}.
            </p>
            <div className="mt-[1.55rem] flex flex-col gap-[0.52rem]">
              {/* Any touch counts as activity and closes this, so Start over acts on touch-down, before it closes. */}
              <KioskButton block>I&apos;m still here</KioskButton>
              <KioskButton block variant="utility" onPointerDown={reset} onClick={reset}>
                Start over
              </KioskButton>
            </div>
          </div>
        </KioskDialog>
      )}
    </>
  );
}
