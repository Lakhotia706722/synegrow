import { type LucideIcon, ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { type ComparisonDelta } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { CountUp } from "@/components/motion/count-up";
import { Skeleton } from "@/components/motion/skeleton";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: number | null;
  format: (value: number) => string;
  icon: LucideIcon;
  hint?: string;
  delta?: ComparisonDelta;
  /** "points" compares rates as percentage-point differences; "relative" as % change. */
  deltaMode?: "relative" | "points";
  /** For metrics such as delivery time, a decrease is an improvement. */
  lowerIsBetter?: boolean;
  loading?: boolean;
}

function DeltaBadge({
  delta,
  mode,
  lowerIsBetter,
}: {
  delta: ComparisonDelta;
  mode: "relative" | "points";
  lowerIsBetter: boolean;
}) {
  const change = mode === "points" ? delta.current - delta.previous : delta.changePercent;

  if (change === null) {
    return (
      <span className="text-xs text-muted-foreground">
        {delta.current > 0 ? "New this period" : "No prior data"}
      </span>
    );
  }

  const rounded = Math.round(change * 10) / 10;
  const direction = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
  const good = direction === "flat" ? null : (direction === "up") !== lowerIsBetter;
  const Icon = direction === "up" ? ArrowUpRight : direction === "down" ? ArrowDownRight : Minus;
  const text = `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}${mode === "points" ? " pts" : "%"}`;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        good === null && "text-muted-foreground",
        good === true && "text-success",
        good === false && "text-destructive",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {text}
      <span className="sr-only">
        {" "}
        versus previous period ({good === null ? "unchanged" : good ? "improvement" : "decline"})
      </span>
      <span className="ml-1 font-normal text-muted-foreground" aria-hidden>
        vs prev.
      </span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  format,
  icon: Icon,
  hint,
  delta,
  deltaMode = "relative",
  lowerIsBetter = false,
  loading,
}: KpiCardProps) {
  return (
    <Card size="sm" className="gap-2">
      <CardContent className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </div>
        {loading || value === null ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <p className="font-heading text-2xl font-semibold tracking-tight">
            <CountUp to={value} format={format} duration={0.8} />
          </p>
        )}
        <div className="min-h-4">
          {delta && !loading ? (
            <DeltaBadge delta={delta} mode={deltaMode} lowerIsBetter={lowerIsBetter} />
          ) : hint ? (
            <p className="text-xs text-muted-foreground">{hint}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
