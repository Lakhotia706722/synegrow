"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { type OrderStatus, MAX_DELIVERY_ATTEMPTS } from "@/lib/types";
import { type OrderAction } from "@/lib/validations/order-action";
import { canTransition } from "@/features/orders/state-machine";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { actionErrorText } from "@/components/orders/action-errors";
import { RiderPickerDialog } from "./rider-picker-dialog";

export interface AdminActionTarget {
  orderId: string;
  awb: string;
  status: OrderStatus;
  version: number;
  attempts: number;
  /** City used to list riders (the pickup city). */
  city: string;
  riderId?: string;
  offerPending: boolean;
  acknowledged: boolean;
  escalated: boolean;
}

/**
 * Admin actions for one order, shown only when the order's state allows them.
 * Each goes through the actions API with the version the admin is looking at,
 * which re-checks permission and state and records an audit entry.
 */
export function AdminOrderActions({ target, onDone, compact = false }: { target: AdminActionTarget; onDone: () => void; compact?: boolean }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const t = target;

  async function run(action: OrderAction, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      await api.orders.act(t.orderId, action);
      toast({ title: done, description: t.awb, variant: "success" });
      return true;
    } catch (e) {
      toast({ ...actionErrorText(e), variant: "destructive" });
      return false;
    } finally {
      setBusy(false);
      onDone();
    }
  }

  const v = t.version;
  const overLimit = t.attempts >= MAX_DELIVERY_ATTEMPTS;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={`Actions for ${t.awb}`} role="group">
      {t.status === "created" && (
        <Button size="sm" disabled={busy} onClick={() => void run({ type: "confirm", expectedVersion: v }, "Order confirmed")}>
          Confirm
        </Button>
      )}
      {t.status === "confirmed" && !t.offerPending && (
        <>
          <RiderPickerDialog
            trigger="Offer to rider"
            triggerVariant="default"
            title={`Offer ${t.awb} to a rider`}
            description="The rider gets the job offer with a 30-second countdown. If they decline or let it expire, it moves to the next nearest rider."
            confirmLabel="Send offer"
            city={t.city}
            disabled={busy}
            onPick={(riderId) => run({ type: "offer", expectedVersion: v, riderId }, "Offer sent")}
          />
          <RiderPickerDialog
            trigger="Assign directly"
            title={`Assign ${t.awb}`}
            description="The rider gets the job without an offer. Use when you've already agreed it with them."
            confirmLabel="Assign"
            city={t.city}
            disabled={busy}
            onPick={(riderId) => run({ type: "assign", expectedVersion: v, riderId }, "Rider assigned")}
          />
          {!compact && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run({ type: "request-rider", expectedVersion: v }, "Offered to the nearest rider")}>
              Offer to nearest
            </Button>
          )}
        </>
      )}
      {t.status === "assigned" && (
        <RiderPickerDialog
          trigger="Reassign"
          title={`Reassign ${t.awb}`}
          description="The current rider is released and the job goes to the rider you choose. Only before pickup."
          confirmLabel="Reassign"
          city={t.city}
          excludeRiderId={t.riderId}
          disabled={busy}
          onPick={(riderId) => run({ type: "reassign", expectedVersion: v, riderId }, "Rider reassigned")}
        />
      )}
      {t.status === "failed" && !overLimit && (
        <Button size="sm" disabled={busy} onClick={() => void run({ type: "reattempt", expectedVersion: v }, "Reattempt dispatched")}>
          Reattempt
        </Button>
      )}
      {t.status === "failed" && overLimit && (
        <ConfirmActionDialog
          trigger="Override: reattempt"
          triggerVariant="outline"
          title={`Reattempt past ${MAX_DELIVERY_ATTEMPTS} attempts?`}
          description="This overrides the attempt limit. The reason is saved in the audit log."
          confirmLabel="Approve reattempt"
          noteLabel="Reason for the override (required)"
          noteMinLength={5}
          disabled={busy}
          onConfirm={(note) => run({ type: "reattempt", expectedVersion: v, override: true, overrideReason: note ?? "" }, "Reattempt approved")}
        />
      )}
      {t.status === "failed" && (
        <ConfirmActionDialog
          trigger="Return to origin"
          triggerVariant="outline"
          title={`Return ${t.awb} to origin?`}
          description="The package goes back to the merchant's pickup address. This can't be undone."
          confirmLabel="Start return"
          variant="destructive"
          disabled={busy}
          onConfirm={() => run({ type: "rto", expectedVersion: v }, "Return to origin started")}
        />
      )}
      {canTransition(t.status, "cancelled") && !compact && (
        <ConfirmActionDialog
          trigger="Cancel"
          title={`Cancel ${t.awb}?`}
          description="The order stops here and any rider on it is released. This can't be undone."
          confirmLabel="Cancel order"
          variant="destructive"
          disabled={busy}
          onConfirm={() => run({ type: "cancel", expectedVersion: v }, "Order cancelled")}
        />
      )}
      {!t.acknowledged && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run({ type: "acknowledge", expectedVersion: v }, "Acknowledged")}>
          Acknowledge
        </Button>
      )}
      {!t.escalated && (
        <ConfirmActionDialog
          trigger="Escalate"
          triggerVariant="ghost"
          title={`Escalate ${t.awb}?`}
          description="The merchant is notified with your note. The shipment status doesn't change."
          confirmLabel="Escalate"
          noteLabel="Note for the merchant (required)"
          noteMinLength={5}
          disabled={busy}
          onConfirm={(note) => run({ type: "escalate", expectedVersion: v, note: note ?? "" }, "Escalated to the merchant")}
        />
      )}
    </div>
  );
}
