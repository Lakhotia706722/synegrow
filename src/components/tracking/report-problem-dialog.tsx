"use client";

import { useId, useState, type FormEvent } from "react";
import { CheckCircle2, Flag, Loader2 } from "lucide-react";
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
import { api, ApiClientError } from "@/lib/api/client";
import { PROBLEM_CATEGORIES, type ProblemCategory, problemReportSchema } from "@/lib/validations/tracking";
import { type ProblemReportReceipt } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_DESCRIPTION = 500;

function newRequestId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Lets the customer flag a problem. The report goes to the seller and the
 * operations team as a notification; the customer only gets a reference.
 * One request key per dialog session, so a retry after a network error
 * can never file the report twice.
 */
export function ReportProblemDialog({ token, merchantName }: { token: string; merchantName: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ProblemCategory | null>(null);
  const [description, setDescription] = useState("");
  const [requestId, setRequestId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ProblemReportReceipt | null>(null);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next && !receipt) {
      setRequestId((current) => current || newRequestId());
    }
    if (!next && receipt) {
      // Start fresh next time.
      setReceipt(null);
      setCategory(null);
      setDescription("");
      setRequestId("");
    }
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const parsed = problemReportSchema.safeParse({
      category: category ?? undefined,
      description: description.trim() || undefined,
      requestId,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Choose what went wrong");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setReceipt(await api.track.report(token, parsed.data));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "We couldn't send your report. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" className="w-full sm:w-auto" />}>
        <Flag className="size-4" aria-hidden />
        Report a problem
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {receipt ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-success" aria-hidden />
                {receipt.duplicate ? "Already reported" : "Report sent"}
              </DialogTitle>
              <DialogDescription>
                {receipt.duplicate
                  ? `We already have this report. ${merchantName} and our team are looking into it.`
                  : `${merchantName} and our operations team have been told.`}{" "}
                Your reference is <span className="font-mono font-medium text-foreground">{receipt.reference}</span>.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter showCloseButton />
          </>
        ) : (
          <form onSubmit={submit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Report a problem</DialogTitle>
              <DialogDescription>Tell us what went wrong. We&apos;ll pass it to {merchantName} and our team.</DialogDescription>
            </DialogHeader>

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">What&apos;s the problem?</legend>
              {(Object.entries(PROBLEM_CATEGORIES) as [ProblemCategory, string][]).map(([value, label]) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-[10px] border p-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    category === value ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-category`}
                    value={value}
                    checked={category === value}
                    onChange={() => setCategory(value)}
                    className="accent-[var(--primary)]"
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-description`}>
                Details <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <textarea
                id={`${id}-description`}
                rows={3}
                maxLength={MAX_DESCRIPTION}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full resize-none rounded-[10px] border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                placeholder="Anything that would help, e.g. a good time to deliver"
              />
              <p className="text-right text-xs text-muted-foreground tabular-nums">
                {description.length}/{MAX_DESCRIPTION}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Send report
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
