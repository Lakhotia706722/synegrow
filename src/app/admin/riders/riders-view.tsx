"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Star } from "lucide-react";
import { api, ApiClientError } from "@/lib/api/client";
import { type AdminRiderRow, type RiderStatus } from "@/lib/types";
import { VEHICLE_LABELS } from "@/features/tracking/public-presentation";
import { useLiveQuery } from "@/hooks/use-live-query";
import { useToast } from "@/hooks/use-toast";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/motion/skeleton";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { formatDateTime } from "@/components/orders/order-panels";

const SELECT = "h-9 rounded-lg border border-input bg-background px-3 text-sm";
const PAGE_SIZE = 25;
const STATUS_BADGE: Record<RiderStatus, "success" | "warning" | "outline"> = { available: "success", busy: "warning", offline: "outline" };

export default function AdminRidersPage() {
  const { toast } = useToast();
  const q = useLiveQuery<AdminRiderRow[]>("admin-riders", () => api.admin.riders(), ["rider-updated", "order-updated", "demo-reset"]);
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [city, setCity] = useState(() => params.get("city") ?? "");
  const [hub, setHub] = useState(() => params.get("hub") ?? "");
  const [status, setStatus] = useState<RiderStatus | "">("");
  const [page, setPage] = useState(1);

  const rows = useMemo(() => q.data ?? [], [q.data]);
  const cities = useMemo(() => [...new Set(rows.map((r) => r.city))].sort(), [rows]);
  const hubs = useMemo(
    () => [...new Map(rows.filter((r) => !city || r.city === city).map((r) => [r.hubId, r.hubName])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [rows, city],
  );
  const filtered = rows.filter(
    (r) =>
      (!search || r.name.toLowerCase().includes(search.toLowerCase()) || r.id.toLowerCase().includes(search.toLowerCase())) &&
      (!city || r.city === city) &&
      (!hub || r.hubId === hub) &&
      (!status || r.status === status),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const totals = { available: 0, busy: 0, offline: 0 };
  for (const r of rows) totals[r.status]++;

  async function setAvailability(r: AdminRiderRow, next: "available" | "offline", reason: string | undefined): Promise<boolean> {
    try {
      await api.riders.setAvailability(r.id, next, reason);
      toast({ title: `${r.name} is now ${next === "offline" ? "offline" : "online"}`, variant: "success" });
      return true;
    } catch (e) {
      toast({
        title: "Couldn't change availability",
        description: e instanceof ApiClientError && e.code === "RIDER_HAS_ACTIVE_TASKS" ? `${r.name} still has active jobs.` : e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
      return false;
    } finally {
      q.retry();
    }
  }

  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <PageContainer title="Riders" description={`${rows.length} riders · ${totals.available} available · ${totals.busy} on a job · ${totals.offline} offline`}>
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <Input placeholder="Search name or ID" aria-label="Search riders" value={search} onChange={(e) => reset(setSearch)(e.target.value)} className="sm:w-56" />
          <select value={city} onChange={(e) => { reset(setCity)(e.target.value); setHub(""); }} className={SELECT} aria-label="City">
            <option value="">All cities</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={hub} onChange={(e) => reset(setHub)(e.target.value)} className={SELECT} aria-label="Hub">
            <option value="">All hubs</option>
            {hubs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select value={status} onChange={(e) => reset(setStatus)(e.target.value as RiderStatus | "")} className={SELECT} aria-label="Availability">
            <option value="">Any availability</option>
            <option value="available">Available</option>
            <option value="busy">On a job</option>
            <option value="offline">Offline</option>
          </select>
          <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">{filtered.length} shown</span>
        </CardContent>
      </Card>

      {q.loading && !q.data ? (
        <Skeleton className="h-96 w-full" />
      ) : q.error && !q.data ? (
        <Card><CardContent className="space-y-2 p-6 text-center text-sm"><p>{q.error}</p><Button variant="outline" size="sm" onClick={q.retry}>Try again</Button></CardContent></Card>
      ) : (
        <Card>
          <CardContent className="relative overflow-x-auto p-0">
            <table className="w-full min-w-[860px] text-sm" aria-label="Riders">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="p-3 font-medium">Rider</th>
                  <th scope="col" className="p-3 font-medium">Hub</th>
                  <th scope="col" className="p-3 font-medium">Status</th>
                  <th scope="col" className="p-3 text-right font-medium">Active jobs</th>
                  <th scope="col" className="p-3 text-right font-medium">Delivered</th>
                  <th scope="col" className="p-3 text-right font-medium">Failed</th>
                  <th scope="col" className="p-3 text-right font-medium">Success</th>
                  <th scope="col" className="p-3 text-right font-medium">Rating</th>
                  <th scope="col" className="p-3 font-medium"><span className="sr-only">Availability</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">No riders match these filters.</td></tr>
                )}
                {visible.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3">
                      <p className="font-medium">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{r.id} · {VEHICLE_LABELS[r.vehicleType]} · {r.phone}</p>
                      {r.locationUpdatedAt && <p className="text-[11px] text-muted-foreground">Last fix {formatDateTime(r.locationUpdatedAt)}</p>}
                    </td>
                    <td className="p-3 text-xs">{r.hubName}<br /><span className="text-muted-foreground">{r.city}</span></td>
                    <td className="p-3">
                      <Badge variant={STATUS_BADGE[r.status]}>{r.status === "busy" ? "On a job" : r.status}</Badge>
                      {r.pendingOffers > 0 && <p className="mt-1 text-[11px] text-muted-foreground">Holding an offer</p>}
                    </td>
                    <td className="p-3 text-right tabular-nums">{r.activeJobs}</td>
                    <td className="p-3 text-right tabular-nums">{r.deliveredCount}</td>
                    <td className="p-3 text-right tabular-nums">{r.failedCount}</td>
                    <td className="p-3 text-right tabular-nums">{r.deliveredCount + r.failedCount === 0 ? "—" : `${r.successRate}%`}</td>
                    <td className="p-3 text-right tabular-nums">
                      <span className="inline-flex items-center gap-0.5"><Star className="size-3 fill-current text-warning" aria-hidden />{r.rating.toFixed(1)}</span>
                    </td>
                    <td className="p-3 text-right">
                      {r.status === "offline" ? (
                        <ConfirmActionDialog
                          trigger="Set online"
                          triggerVariant="outline"
                          title={`Set ${r.name} online?`}
                          description="They become eligible for job offers again. This is recorded in the audit log."
                          confirmLabel="Set online"
                          noteLabel="Reason (optional)"
                          onConfirm={(note) => setAvailability(r, "available", note)}
                        />
                      ) : (
                        <ConfirmActionDialog
                          trigger="Set offline"
                          triggerVariant="outline"
                          title={`Set ${r.name} offline?`}
                          description={r.activeJobs > 0 ? `${r.name} has ${r.activeJobs} active job(s); reassign them first or this will be refused.` : "They stop receiving job offers. This is recorded in the audit log."}
                          confirmLabel="Set offline"
                          noteLabel="Reason (optional)"
                          onConfirm={(note) => setAvailability(r, "offline", note)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2" aria-label="Rider pages">
          <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground tabular-nums">Page {current} of {pages}</span>
          <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</Button>
        </nav>
      )}
    </PageContainer>
  );
}
