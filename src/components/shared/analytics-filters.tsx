"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { type AnalyticsFilters, type DatePreset, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { CITIES } from "@/lib/mock/seed/geography";
import { SERVICE_TYPES } from "@/features/analytics/metrics";
import { formatDateRange } from "@/lib/format";
import { CalendarDays, Filter, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

interface AnalyticsFilterBarProps {
  filters: AnalyticsFilters;
  onChange: (filters: AnalyticsFilters) => void;
  /** Hide filters that do not apply to the current view. */
  hideCity?: boolean;
  hideCompare?: boolean;
  className?: string;
}

const PRESETS: { label: string; value: DatePreset }[] = [
  { label: "Today", value: "today" },
  { label: "7 days", value: "7d" },
  { label: "30 days", value: "30d" },
  { label: "90 days", value: "90d" },
  { label: "12 months", value: "12m" },
  { label: "Custom", value: "custom" },
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** ISO instant → yyyy-mm-dd in browser-local time (what <input type="date"> expects). */
function toInputDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** yyyy-mm-dd → local start or end of that day as ISO. */
function fromInputDate(value: string, endOfDay: boolean): string | undefined {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  const date = endOfDay ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d);
  return date.toISOString();
}

export function AnalyticsFilterBar({
  filters,
  onChange,
  hideCity,
  hideCompare,
  className,
}: AnalyticsFilterBarProps) {
  const [expanded, setExpanded] = useState(false);

  function setPreset(preset: DatePreset) {
    if (preset === "custom") {
      onChange({ ...filters, preset, dateFrom: filters.dateFrom, dateTo: filters.dateTo });
    } else {
      onChange({ ...filters, preset, dateFrom: undefined, dateTo: undefined });
    }
  }

  function setDate(field: "dateFrom" | "dateTo", value: string) {
    const iso = fromInputDate(value, field === "dateTo");
    if (!iso) return;
    onChange({ ...filters, preset: "custom", [field]: iso });
  }

  const invalidRange =
    filters.preset === "custom" &&
    !!filters.dateFrom &&
    !!filters.dateTo &&
    new Date(filters.dateFrom) > new Date(filters.dateTo);

  const activeCount = [!hideCity && filters.city, filters.serviceType, !hideCompare && filters.compare].filter(
    Boolean,
  ).length;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="-mx-1 flex max-w-full items-center gap-1.5 overflow-x-auto px-1 pb-1 sm:pb-0"
          role="group"
          aria-label="Date range"
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          {PRESETS.map((p) => (
            <Button
              key={p.value}
              variant={filters.preset === p.value ? "default" : "outline"}
              size="sm"
              aria-pressed={filters.preset === p.value}
              onClick={() => setPreset(p.value)}
              className="h-7 shrink-0 text-xs"
            >
              {p.label}
            </Button>
          ))}
        </div>
        {filters.dateFrom && filters.dateTo && !invalidRange && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatDateRange(new Date(filters.dateFrom), new Date(filters.dateTo))}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            aria-controls="analytics-filter-panel"
            className="h-7 gap-1 text-xs"
          >
            <Filter className="h-3 w-3" aria-hidden />
            Filters
            {activeCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                {activeCount}
              </span>
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange({})}
            className="h-7 gap-1 text-xs"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            Reset
          </Button>
        </div>
      </div>

      {filters.preset === "custom" && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="analytics-from" className="text-xs text-muted-foreground">From</Label>
            <Input
              id="analytics-from"
              type="date"
              className="h-8 w-auto text-xs"
              value={toInputDate(filters.dateFrom)}
              max={toInputDate(filters.dateTo) || undefined}
              onChange={(e) => setDate("dateFrom", e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="analytics-to" className="text-xs text-muted-foreground">To</Label>
            <Input
              id="analytics-to"
              type="date"
              className="h-8 w-auto text-xs"
              value={toInputDate(filters.dateTo)}
              min={toInputDate(filters.dateFrom) || undefined}
              onChange={(e) => setDate("dateTo", e.target.value)}
            />
          </div>
          {invalidRange && (
            <p className="text-xs text-danger" role="alert">
              Start date must be on or before end date.
            </p>
          )}
        </div>
      )}

      {expanded && (
        <div
          id="analytics-filter-panel"
          className="flex flex-wrap items-center gap-4 rounded-[10px] border border-border bg-card p-3"
        >
          {!hideCity && (
            <div className="flex items-center gap-2">
              <Label htmlFor="analytics-city" className="whitespace-nowrap text-xs text-muted-foreground">
                Delivery city
              </Label>
              <select
                id="analytics-city"
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                value={filters.city ?? ""}
                onChange={(e) => onChange({ ...filters, city: e.target.value || undefined })}
              >
                <option value="">All cities</option>
                {CITIES.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <Label htmlFor="analytics-service" className="whitespace-nowrap text-xs text-muted-foreground">
              Service
            </Label>
            <select
              id="analytics-service"
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              value={filters.serviceType ?? ""}
              onChange={(e) =>
                onChange({ ...filters, serviceType: (e.target.value || undefined) as ServiceType | undefined })
              }
            >
              <option value="">All services</option>
              {SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>{SERVICE_CONFIGS[st].label}</option>
              ))}
            </select>
          </div>

          {!hideCompare && (
            <div className="flex items-center gap-2">
              <Label htmlFor="analytics-compare" className="whitespace-nowrap text-xs text-muted-foreground">
                Compare with previous period
              </Label>
              <Switch
                id="analytics-compare"
                checked={filters.compare ?? false}
                onCheckedChange={(checked: boolean) => onChange({ ...filters, compare: checked })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
