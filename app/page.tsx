import { cookies } from "next/headers";
import { Suspense } from "react";
import { isLoungeDevice, LOUNGE_COOKIE } from "@/lib/device-token";
import { ScreenList, Welcome } from "@/components/lounge";

/** Guests see a pointer to their table's QR code; the lounge's own devices see their screens. */
export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeFor />
    </Suspense>
  );
}

async function HomeFor() {
  if (!isLoungeDevice((await cookies()).get(LOUNGE_COOKIE)?.value)) return <Welcome />;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <ScreenList title="Screens" />
    </main>
  );
}
