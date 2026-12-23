"use client";

import { ErrorScreen } from "@/components/ui/error-screen";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <div data-screen="staff"><ErrorScreen error={error} retry={retry} hint="The tablet couldn't load the floor. Try again, or check the Wi-Fi." /></div>;
}
