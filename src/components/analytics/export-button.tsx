"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface ExportButtonProps {
  label?: string;
  /** Returns the number of exported rows. */
  onExport: () => Promise<number> | number;
  disabled?: boolean;
}

export function ExportButton({ label = "Export CSV", onExport, disabled }: ExportButtonProps) {
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  async function handleClick() {
    setBusy(true);
    try {
      const rows = await onExport();
      toast({
        title: rows > 0 ? "Export ready" : "Nothing to export",
        description: rows > 0 ? `${rows} row${rows === 1 ? "" : "s"} downloaded as CSV.` : "No rows match the current filters.",
        variant: rows > 0 ? "success" : "warning",
      });
    } catch {
      toast({ title: "Export failed", description: "Please try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleClick} disabled={disabled || busy}>
      {busy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden /> : <Download className="mr-1.5 size-3.5" aria-hidden />}
      {label}
    </Button>
  );
}
