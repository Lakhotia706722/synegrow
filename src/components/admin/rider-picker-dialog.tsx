"use client";

import { useId, useState, type FormEvent } from "react";
import { type AdminRiderRow } from "@/lib/types";
import { api } from "@/lib/api/client";
import { VEHICLE_LABELS } from "@/features/tracking/public-presentation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

/**
 * Pick an available rider in the order's city. The list is a convenience;
 * the actions API re-checks availability, city and live offers.
 */
export function RiderPickerDialog({
  trigger,
  title,
  description,
  confirmLabel,
  city,
  excludeRiderId,
  disabled,
  triggerVariant = "outline",
  onPick,
}: {
  trigger: string;
  title: string;
  description: string;
  confirmLabel: string;
  city: string;
  excludeRiderId?: string;
  disabled?: boolean;
  triggerVariant?: "default" | "outline";
  onPick: (riderId: string) => Promise<boolean>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [riders, setRiders] = useState<AdminRiderRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);

  async function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    setChoice("");
    setRiders(null);
    setLoadError(null);
    try {
      const all = await api.admin.riders();
      setRiders(
        all
          .filter((r) => r.city === city && r.status === "available" && r.pendingOffers === 0 && r.id !== excludeRiderId)
          .sort((a, b) => b.rating - a.rating),
      );
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Couldn't load riders.");
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!choice) return;
    setBusy(true);
    try {
      if (await onPick(choice)) setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => void onOpenChange(next)}>
      <DialogTrigger render={<Button size="sm" variant={triggerVariant} disabled={disabled} />}>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
          {!riders && !loadError && <p className="text-sm text-muted-foreground">Loading available riders…</p>}
          {riders && riders.length === 0 && (
            <p className="text-sm text-muted-foreground">No rider in {city} is available right now.</p>
          )}
          {riders && riders.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-rider`}>Available riders in {city}</Label>
              <select
                id={`${id}-rider`}
                value={choice}
                onChange={(e) => setChoice(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                required
              >
                <option value="">Choose a rider</option>
                {riders.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {VEHICLE_LABELS[r.vehicleType]} · {r.hubName} · ★ {r.rating.toFixed(1)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <DialogFooter>
            <Button type="submit" disabled={busy || !choice}>
              {busy ? "Working…" : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
