"use client";

import { useSyncExternalStore } from "react";
import { MessageSquareText } from "lucide-react";
import { DEMO_MODE } from "@/config/demo";
import { getDemoOutbox, subscribeDemoOutbox } from "@/lib/mock/customer-verification";

const EMPTY: readonly never[] = [];

/**
 * Stands in for the customer's phone in demo mode: Release 1 sends no real
 * SMS, so codes "sent" by the mock API appear here. Not rendered at all in a
 * normal production build.
 */
export function DemoSmsInbox() {
  const messages = useSyncExternalStore(subscribeDemoOutbox, getDemoOutbox, () => EMPTY);
  if (!DEMO_MODE || messages.length === 0) return null;
  const latest = messages[0]!;

  return (
    <aside
      aria-label="Demo SMS inbox"
      className="rounded-[10px] border border-dashed border-warning/50 bg-warning/5 p-3 text-sm"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-warning">
        <MessageSquareText className="size-3.5" aria-hidden />
        Demo only: simulated SMS
      </p>
      <p className="mt-1.5 text-muted-foreground">
        To {latest.maskedPhone}: your Synegrow verification code is{" "}
        <span className="font-mono text-base font-semibold tracking-widest text-foreground tabular-nums">{latest.code}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">No real message is sent. This panel never appears in production.</p>
    </aside>
  );
}
