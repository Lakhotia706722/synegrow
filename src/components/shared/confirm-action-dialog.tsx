"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * A button that asks before doing something hard to undo. With `noteLabel`
 * it also collects a note (required when `noteMinLength` is set), passed to
 * `onConfirm`. The dialog closes only when `onConfirm` resolves true.
 */
export function ConfirmActionDialog({
  trigger,
  title,
  description,
  confirmLabel,
  variant = "default",
  disabled,
  noteLabel,
  noteMinLength,
  onConfirm,
  triggerVariant,
  triggerSize = "sm",
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  variant?: "default" | "destructive";
  disabled?: boolean;
  noteLabel?: string;
  noteMinLength?: number;
  onConfirm: (note: string | undefined) => Promise<boolean>;
  triggerVariant?: "default" | "outline" | "destructive" | "ghost" | "secondary";
  triggerSize?: "sm" | "default" | "lg";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = note.trim();
    if (noteMinLength && trimmed.length < noteMinLength) {
      setError(`Add a note of at least ${noteMinLength} characters.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (await onConfirm(trimmed || undefined)) {
        setOpen(false);
        setNote("");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setError(null); }}>
      <DialogTrigger render={<Button variant={triggerVariant ?? (variant === "destructive" ? "destructive" : "default")} size={triggerSize} disabled={disabled} />}>
        {trigger}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {noteLabel && (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-note`}>{noteLabel}</Label>
              <textarea
                id={`${id}-note`}
                rows={3}
                maxLength={280}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <DialogFooter>
            <Button type="submit" variant={variant} disabled={busy}>
              {busy ? "Working…" : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
