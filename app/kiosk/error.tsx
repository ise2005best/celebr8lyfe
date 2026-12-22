"use client";

import { ErrorScreen } from "@/components/ui/error-screen";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <div data-screen="kiosk"><ErrorScreen error={error} retry={retry} hint="Sorry, the screen couldn't load. Try again, or order at the bar." /></div>;
}
