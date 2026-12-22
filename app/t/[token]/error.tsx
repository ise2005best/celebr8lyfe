"use client";

import { ErrorScreen } from "@/components/ui/error-screen";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <div data-v2><ErrorScreen error={error} retry={retry} hint="We couldn't load your table. Try again, or call a waiter over." /></div>;
}
