"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setUpDevice } from "./actions";

export function SetupForm() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await setUpDevice({ code });
          if (res.ok) location.reload();
          else setError(res.message ?? "Something went wrong.");
        });
      }}
    >
      <label className="block">
        <span className="text-sm font-medium text-muted">Setup code</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="mt-1.5 h-13 w-full rounded-xl border border-transparent bg-raised px-4 text-lg outline-none placeholder:text-subtle focus:border-gold/60"
        />
      </label>
      {error && <p className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" size="lg" block disabled={pending || !code.trim()}>
        {pending ? "Checking…" : "Set up this device"}
      </Button>
    </form>
  );
}
