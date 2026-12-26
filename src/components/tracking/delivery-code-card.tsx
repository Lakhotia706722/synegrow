"use client";

import { useEffect, useState } from "react";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiClientError } from "@/lib/api/client";
import { type DeliveryCodeReveal, type DeliveryCodeSession } from "@/lib/types";
import { CustomerOtpForm } from "./customer-otp-form";

/**
 * The code the customer gives the rider at the door. Never part of the
 * tracking response: it is fetched separately, only after the customer proves
 * their mobile number, and kept in this component's state only (not in the
 * URL, storage or logs). It is cleared when the verified session ends.
 */
export function DeliveryCodeCard({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<DeliveryCodeSession | null>(null);
  const [reveal, setReveal] = useState<DeliveryCodeReveal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Forget the code when the session expires.
  useEffect(() => {
    if (!reveal) return;
    const ms = new Date(reveal.visibleUntil).getTime() - Date.now();
    const t = setTimeout(() => {
      setReveal(null);
      setSession(null);
    }, Math.max(0, ms));
    return () => clearTimeout(t);
  }, [reveal]);

  async function fetchCode(s: DeliveryCodeSession) {
    setBusy(true);
    setError(null);
    try {
      setReveal(await api.track.deliveryCode(token, s.sessionToken));
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "We couldn't load the code. Try again.");
      if (e instanceof ApiClientError && e.status === 401) setSession(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="code-heading" className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
          <KeyRound className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="code-heading" className="font-medium">Delivery code</h2>
          <p className="text-sm text-muted-foreground">
            Give this code to the rider when your package arrives. To keep it safe, verify your mobile number first.
          </p>
        </div>
      </div>

      {reveal ? (
        <div className="rounded-[10px] border border-success/30 bg-success/5 p-4 text-center">
          <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-success">
            <ShieldCheck className="size-3.5" aria-hidden /> Verified
          </p>
          <p className="mt-1 font-mono text-4xl font-semibold tracking-[0.4em] tabular-nums" aria-label={`Delivery code ${reveal.code.split("").join(" ")}`}>
            {reveal.code}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Hidden again at {new Date(reveal.visibleUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}. Only share it with the rider at your door.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => {
              setReveal(null);
              setSession(null);
              setOpen(false);
            }}
          >
            Hide code
          </Button>
        </div>
      ) : session ? (
        <div className="space-y-2">
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={busy} onClick={() => void fetchCode(session)}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Show code
          </Button>
        </div>
      ) : open ? (
        <CustomerOtpForm
          purpose="delivery_code"
          token={token}
          sendLabel="Send verification code"
          phoneHint="Use the number you gave the seller for this order."
          onVerified={(result) => {
            if (result.purpose !== "delivery_code") return;
            setSession(result.session);
            void fetchCode(result.session);
          }}
        />
      ) : (
        <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
          Verify to see code
        </Button>
      )}
    </section>
  );
}
