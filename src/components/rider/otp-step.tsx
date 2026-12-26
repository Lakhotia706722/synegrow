"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Four-digit code entry for pickup or delivery. The API checks the code. */
export function OtpStep({
  label,
  hint,
  submitLabel,
  busy,
  error,
  onSubmit,
}: {
  label: string;
  hint: string;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  onSubmit: (otp: string) => void;
}) {
  const id = useId();
  const [otp, setOtp] = useState("");
  const [local, setLocal] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(otp)) return setLocal("Enter the 4-digit code.");
    setLocal(null);
    onSubmit(otp);
  }

  const shown = local ?? error;
  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={4}
        value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))}
        aria-invalid={shown ? true : undefined}
        aria-describedby={`${id}-hint`}
        className="h-12 text-center font-mono text-xl tracking-[0.5em]"
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>
      {shown && <p role="alert" className="text-sm text-danger">{shown}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Checking…" : submitLabel}
      </Button>
    </form>
  );
}
