import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { isLoungeDevice, LOUNGE_COOKIE } from "@/lib/device-token";
import { ScreenList } from "@/components/lounge";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up a device", robots: { index: false } };

/** Once per lounge device: the setup code lets this browser open the kiosk and staff screens. */
export default function SetupPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <Suspense fallback={null}>
        <Setup />
      </Suspense>
    </main>
  );
}

async function Setup() {
  const ready = isLoungeDevice((await cookies()).get(LOUNGE_COOKIE)?.value);
  if (!ready) {
    return (
      <>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Set up a lounge device</h1>
          <p className="mt-2 text-muted">For the kiosk, the waiter iPads and the bar and kitchen screens. The manager has the setup code.</p>
        </div>
        <SetupForm />
      </>
    );
  }
  return <ScreenList title="This device is set up" />;
}
