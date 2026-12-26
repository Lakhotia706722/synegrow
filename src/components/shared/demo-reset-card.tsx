"use client";

import { useState } from "react";
import { DEMO_MODE } from "@/config/demo";
import { RotateCcw, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { resetDemoDatabase } from "@/lib/mock/db";
import { broadcastChange } from "@/lib/mock/sync";
import { SESSION_STORAGE_KEY } from "@/lib/api/session";

/** Saved demo state cleared by a reset. Theme and sidebar preferences are kept. */
const DEMO_STORAGE_KEYS = [
  SESSION_STORAGE_KEY,
  "synegrow-booking",
  "synegrow-booking-step",
  "synegrow-onboarding",
  "synegrow-merchant-prefs",
  "synegrow-rate-limits",
];

/** Shown in development, or in a build with NEXT_PUBLIC_DEMO_MODE=true. Never in a normal production build. */
export const DEMO_RESET_AVAILABLE = DEMO_MODE;

export function DemoResetCard() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!DEMO_RESET_AVAILABLE) return null;

  async function handleReset() {
    setBusy(true);
    try {
      // Tell other tabs first so they let go of the database.
      broadcastChange("demo-reset", { id: "all" });
      await resetDemoDatabase();
      for (const key of DEMO_STORAGE_KEYS) localStorage.removeItem(key);
      document.cookie = "session=; path=/; max-age=0; SameSite=Lax";
      window.location.reload();
    } catch (e) {
      setBusy(false);
      toast({
        title: "Reset failed",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reset demo data</CardTitle>
        <CardDescription>
          Development and demo builds only. Deletes every order, rider change and notification stored in this browser,
          signs you out, and reloads the original sample data. Theme and sidebar settings are kept.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
          <DialogTrigger render={<Button variant="destructive" />}>
            <RotateCcw className="mr-1.5 size-4" />
            Reset demo data
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reset all demo data?</DialogTitle>
              <DialogDescription>
                Orders you created, status changes and settings saved in this browser will be lost. Other open Synegrow
                tabs will reload. This can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" disabled={busy} />}>Keep my data</DialogClose>
              <Button variant="destructive" onClick={handleReset} disabled={busy}>
                {busy && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Reset and reload
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
