import { type ExceptionSeverity } from "@/lib/types";

export const SEVERITY_BADGE: Record<ExceptionSeverity, "destructive" | "warning" | "secondary" | "outline"> = {
  critical: "destructive",
  high: "warning",
  medium: "secondary",
  low: "outline",
};
