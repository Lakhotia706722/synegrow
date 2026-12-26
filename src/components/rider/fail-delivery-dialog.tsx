"use client";

import { useId, useState, type FormEvent } from "react";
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
import { type FailureReason, FAILURE_REASONS, FAILURE_REASON_LABELS, MAX_DELIVERY_ATTEMPTS } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * "Couldn't deliver": a reason is required, and a note when the reason is
 * Other (the API enforces both). The parent sends the action.
 */
export function FailDeliveryDialog({
  attempt,
  busy,
  onSubmit,
}: {
  /** The attempt this would be, 1-based. */
  attempt: number;
  busy: boolean;
  onSubmit: (reason: FailureReason, note: string | undefined) => Promise<boolean>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FailureReason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) return setError("Choose why the delivery couldn't be made.");
    if (reason === "other" && !note.trim()) return setError("Add a short note when the reason is Other.");
    setError(null);
    const done = await onSubmit(reason, note.trim() || undefined);
    if (done) {
      setOpen(false);
      setReason(null);
      setNote("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setError(null); }}>
      <DialogTrigger render={<Button variant="outline" className="w-full" disabled={busy} />}>Couldn&apos;t deliver</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Record a failed attempt</DialogTitle>
            <DialogDescription>
              This is attempt {attempt} of {MAX_DELIVERY_ATTEMPTS}. The merchant and the operations team are told the reason.
            </DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Reason</legend>
            {FAILURE_REASONS.map((r) => (
              <label
                key={r}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                  reason === r ? "border-primary bg-primary/5" : "border-border",
                )}
              >
                <input type="radio" name={`${id}-reason`} value={r} checked={reason === r} onChange={() => setReason(r)} />
                {FAILURE_REASON_LABELS[r]}
              </label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-note`}>Note {reason === "other" ? "(required)" : "(optional)"}</Label>
            <textarea
              id={`${id}-note`}
              value={note}
              maxLength={280}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <DialogFooter>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy ? "Saving…" : "Record failed attempt"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
