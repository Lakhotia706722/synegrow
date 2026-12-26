"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiClientError } from "@/lib/api/client";
import { customerPhoneSchema, otpVerifySchema } from "@/lib/validations/tracking";
import { type OtpChallenge, type OtpVerifyResult } from "@/lib/types";
import { DemoSmsInbox } from "./demo-sms-inbox";

export interface CustomerOtpFormProps {
  purpose: "lookup" | "delivery_code";
  /** delivery_code only. */
  token?: string;
  onVerified: (result: OtpVerifyResult) => void;
  /** Shown under the phone field. */
  phoneHint?: string;
  sendLabel?: string;
}

function messageOf(e: unknown): string {
  return e instanceof ApiClientError ? e.message : "Something went wrong. Check your connection and try again.";
}

/**
 * Two steps: the customer's mobile number, then the 6-digit code "sent" to it.
 * The code is typed by the customer and only ever sent to the verify
 * endpoint; this component never receives it from the API.
 */
export function CustomerOtpForm({ purpose, token, onVerified, phoneHint, sendLabel = "Send code" }: CustomerOtpFormProps) {
  const id = useId();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Set when a code is sent; not read during render on the server (prerender can't read the clock).
  const [now, setNow] = useState(0);

  // Ticks only while a resend countdown is showing.
  const resendAt = challenge ? new Date(challenge.resendAfter).getTime() : 0;
  const waiting = challenge !== null && resendAt > now;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waiting]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    const parsed = customerPhoneSchema.safeParse(phone);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid mobile number");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next =
        purpose === "lookup"
          ? await api.track.requestOtp({ purpose, phone: parsed.data })
          : await api.track.requestOtp({ purpose, phone: parsed.data, token: token ?? "" });
      setChallenge(next);
      setCode("");
      setNow(Date.now());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy || !challenge) return;
    const parsed = otpVerifySchema.safeParse({ challengeId: challenge.challengeId, code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter the 6-digit code");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.track.verifyOtp(parsed.data);
      setCode("");
      onVerified(result);
    } catch (err) {
      setError(messageOf(err));
      // An expired or locked code can't be retried: go back to sending a new one.
      if (err instanceof ApiClientError && err.code === "OTP_EXPIRED") setChallenge(null);
    } finally {
      setBusy(false);
    }
  }

  const errorId = `${id}-error`;

  if (!challenge) {
    return (
      <form onSubmit={send} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-phone`}>Mobile number</Label>
          <Input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          {phoneHint && <p className="text-xs text-muted-foreground">{phoneHint}</p>}
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {sendLabel}
        </Button>
      </form>
    );
  }

  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <div className="space-y-3">
      <form onSubmit={verify} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-code`}>Code sent to {challenge.maskedPhone}</Label>
          <Input
            id={`${id}-code`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6-digit code"
            className="font-mono tracking-[0.3em] tabular-nums"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            autoFocus
          />
          <p className="text-xs text-muted-foreground">The code works for 5 minutes.</p>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Verify
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Button
          type="button"
          variant="link"
          className="h-auto px-0"
          onClick={() => {
            setChallenge(null);
            setError(null);
          }}
        >
          Change number
        </Button>
        <Button type="button" variant="link" className="h-auto px-0" disabled={busy || waiting} onClick={() => void send()}>
          {waiting ? `Resend in ${secondsLeft}s` : "Resend code"}
        </Button>
      </div>
      <DemoSmsInbox />
    </div>
  );
}
