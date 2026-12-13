import Link from "next/link";

// Shared by the home page, /setup and /lounge-only.

const SCREENS = [
  { href: "/kiosk", label: "Kiosk", sub: "Order and pay at the entrance" },
  { href: "/waiter", label: "Waiter", sub: "The floor, alerts and table bills" },
  { href: "/station/bar", label: "Bar", sub: "Bar tickets" },
  { href: "/station/kitchen", label: "Kitchen", sub: "Kitchen tickets" },
];

/** The lounge's screens, for a device that has been set up. */
export function ScreenList({ title }: { title: string }) {
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-muted">Open a screen, then add it to the Home Screen (Share, then Add to Home Screen) so it opens on its own.</p>
      </div>
      <nav className="flex flex-col gap-3">
        {SCREENS.map((s) => (
          <Link key={s.href} href={s.href} className="block rounded-xl bg-gold-soft px-6 py-4 hover:bg-gold/20">
            <span className="block text-lg font-semibold tracking-tight">{s.label}</span>
            <span className="mt-1 block text-sm text-muted">{s.sub}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

/** What a guest's own device sees: a pointer to the table's QR code. */
export function Welcome() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="text-2xl font-semibold tracking-tight">
        Celebr8<span className="text-gold">Lyfe</span>
      </div>
      <p className="text-lg">To order, scan the QR code on your table.</p>
      <p className="text-sm text-muted">Or order at the kiosk by the entrance.</p>
    </main>
  );
}
