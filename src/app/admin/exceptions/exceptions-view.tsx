"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { type ExceptionItem, type ExceptionKind, type ExceptionSeverity, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { EXCEPTION_KIND_LABELS } from "@/features/admin/exceptions";
import { useLiveQuery } from "@/hooks/use-live-query";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import { formatDateTime } from "@/components/orders/order-panels";
import { AdminOrderActions } from "@/components/admin/admin-order-actions";
import { SEVERITY_BADGE } from "@/components/admin/severity";

const SELECT = "h-9 rounded-lg border border-input bg-background px-3 text-sm";
const PAGE_SIZE = 20;

export default function AdminExceptionsPage() {
  const q = useLiveQuery<ExceptionItem[]>("admin-exceptions", () => api.admin.exceptions(), [
    "order-updated",
    "notification-created",
    "demo-reset",
  ]);
  const [kind, setKind] = useState<ExceptionKind | "">("");
  const [severity, setSeverity] = useState<ExceptionSeverity | "">("");
  const [city, setCity] = useState("");
  const [service, setService] = useState<ServiceType | "">("");
  const [state, setState] = useState<"open" | "acknowledged" | "escalated" | "all">("open");
  const [page, setPage] = useState(1);

  const items = useMemo(() => q.data ?? [], [q.data]);
  const cities = useMemo(() => [...new Set(items.map((i) => i.city))].sort(), [items]);
  const filtered = useMemo(
    () =>
      items.filter(
        (i) =>
          (!kind || i.kinds.includes(kind)) &&
          (!severity || i.severity === severity) &&
          (!city || i.city === city) &&
          (!service || i.serviceType === service) &&
          (state === "all" ||
            (state === "open" && !i.acknowledged) ||
            (state === "acknowledged" && i.acknowledged) ||
            (state === "escalated" && i.escalated)),
      ),
    [items, kind, severity, city, service, state],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const counts = useMemo(() => {
    const c: Record<ExceptionSeverity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const i of items) if (!i.acknowledged) c[i.severity]++;
    return c;
  }, [items]);

  const set = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  return (
    <PageContainer title="Exceptions" description="Orders that need an operator, most severe first">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(Object.keys(counts) as ExceptionSeverity[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => set(setSeverity)(severity === s ? "" : s)}
            aria-pressed={severity === s}
            className="rounded-xl border bg-card p-3 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary"
          >
            <span className="text-xs capitalize text-muted-foreground">{s} · open</span>
            <span className="block font-heading text-2xl font-semibold tabular-nums">{counts[s]}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <select value={state} onChange={(e) => set(setState)(e.target.value as typeof state)} className={SELECT} aria-label="Queue state">
            <option value="open">Not acknowledged</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="escalated">Escalated</option>
            <option value="all">All</option>
          </select>
          <select value={kind} onChange={(e) => set(setKind)(e.target.value as ExceptionKind | "")} className={SELECT} aria-label="Exception type">
            <option value="">All types</option>
            {(Object.keys(EXCEPTION_KIND_LABELS) as ExceptionKind[]).map((k) => (
              <option key={k} value={k}>{EXCEPTION_KIND_LABELS[k]}</option>
            ))}
          </select>
          <select value={severity} onChange={(e) => set(setSeverity)(e.target.value as ExceptionSeverity | "")} className={SELECT} aria-label="Severity">
            <option value="">All severities</option>
            {(["critical", "high", "medium", "low"] as const).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select value={city} onChange={(e) => set(setCity)(e.target.value)} className={SELECT} aria-label="City">
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={service} onChange={(e) => set(setService)(e.target.value as ServiceType | "")} className={SELECT} aria-label="Service">
            <option value="">All services</option>
            {(Object.keys(SERVICE_CONFIGS) as ServiceType[]).map((s) => (
              <option key={s} value={s}>{SERVICE_CONFIGS[s].label}</option>
            ))}
          </select>
          <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
            {filtered.length} of {items.length}
          </span>
        </CardContent>
      </Card>

      {q.loading && !q.data ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading exceptions">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
      ) : q.error && !q.data ? (
        <Card>
          <CardContent className="space-y-2 p-6 text-center text-sm">
            <p>{q.error}</p>
            <Button variant="outline" size="sm" onClick={q.retry}>Try again</Button>
          </CardContent>
        </Card>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {items.length === 0 ? "Nothing needs attention right now." : "No exceptions match these filters."}
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Exception queue">
          {visible.map((i) => (
            <li key={i.orderId}>
              <Card>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={SEVERITY_BADGE[i.severity]} className="capitalize">{i.severity}</Badge>
                        <span className="text-sm font-semibold">{i.title}</span>
                        {i.acknowledged && <Badge variant="secondary">Acknowledged</Badge>}
                        {i.escalated && <Badge variant="warning">Escalated</Badge>}
                      </div>
                      <p className="break-words text-sm text-muted-foreground">{i.detail}</p>
                    </div>
                    <Link href={`/admin/orders/${i.orderId}`} className="font-mono text-xs font-medium text-primary hover:underline">
                      {i.awb}
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <OrderStatusBadge status={i.status} label={STATUS_LABELS[i.status]} />
                    <ServiceBadge serviceType={i.serviceType} />
                    <span>{i.merchantName}</span>
                    <span>· {i.city}</span>
                    <span>· since {formatDateTime(i.since)}</span>
                    {i.kinds.length > 1 && <span>· also: {i.kinds.slice(1).map((k) => EXCEPTION_KIND_LABELS[k]).join(", ")}</span>}
                  </div>
                  <AdminOrderActions
                    compact
                    target={{
                      orderId: i.orderId,
                      awb: i.awb,
                      status: i.status,
                      version: i.version,
                      attempts: i.attempts,
                      city: i.city,
                      riderId: i.riderId,
                      offerPending: false,
                      acknowledged: i.acknowledged,
                      escalated: i.escalated,
                    }}
                    onDone={q.retry}
                  />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2" aria-label="Exception pages">
          <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground tabular-nums">Page {current} of {pages}</span>
          <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</Button>
        </nav>
      )}
    </PageContainer>
  );
}
