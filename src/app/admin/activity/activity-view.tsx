"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { type ActivityItem } from "@/lib/types";
import { useLiveQuery } from "@/hooks/use-live-query";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/motion/skeleton";
import { formatDateTime } from "@/components/orders/order-panels";

const SELECT = "h-9 rounded-lg border border-input bg-background px-3 text-sm";

/** Platform activity: audit records and shipment status changes, newest first. */
export default function AdminActivityPage() {
  const params = useSearchParams();
  const [source, setSource] = useState<"" | "audit" | "event">(() => (params.get("source") === "audit" ? "audit" : ""));
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(100);
  const q = useLiveQuery<ActivityItem[]>(
    `admin-activity-${source}-${limit}`,
    () => api.admin.activity({ limit, ...(source ? { source } : {}) }),
    ["audit-created", "order-updated", "demo-reset"],
  );
  const needle = search.trim().toLowerCase();
  const items = (q.data ?? []).filter(
    (i) => !needle || i.awb?.toLowerCase().includes(needle) || i.label.toLowerCase().includes(needle) || i.actor.toLowerCase().includes(needle),
  );

  return (
    <PageContainer title="Activity" description="Who did what, and when. Codes and customer contact details are never recorded here.">
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className={SELECT} aria-label="Activity type">
            <option value="">Everything</option>
            <option value="audit">Actions (audit log)</option>
            <option value="event">Status changes</option>
          </select>
          <Input placeholder="Filter by AWB, action or actor" aria-label="Filter activity" value={search} onChange={(e) => setSearch(e.target.value)} className="sm:w-72" />
          <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">{items.length} shown</span>
        </CardContent>
      </Card>
      {q.loading && !q.data ? (
        <Skeleton className="h-96 w-full" />
      ) : q.error && !q.data ? (
        <Card><CardContent className="space-y-2 p-6 text-center text-sm"><p>{q.error}</p><Button variant="outline" size="sm" onClick={q.retry}>Try again</Button></CardContent></Card>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No activity matches.</p>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ol className="divide-y" aria-label="Activity feed">
              {items.map((i) => (
                <li key={i.id} className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-start sm:gap-4">
                  <time dateTime={i.at} className="shrink-0 text-xs text-muted-foreground tabular-nums sm:w-40">{formatDateTime(i.at)}</time>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{i.label}</span>
                      <Badge variant={i.source === "audit" ? "secondary" : "outline"} className="text-[10px]">{i.source === "audit" ? "action" : "status"}</Badge>
                      {i.awb && (
                        <Link href={`/admin/orders/${i.entityId}`} className="font-mono text-xs text-primary hover:underline">{i.awb}</Link>
                      )}
                      {i.entityType === "rider" && <span className="font-mono text-xs text-muted-foreground">{i.entityId}</span>}
                    </p>
                    <p className="break-words text-xs text-muted-foreground">
                      {i.actorRole}{i.actor && i.actor !== i.actorRole ? ` ${i.actor}` : ""} · {i.summary}
                      {i.reason ? ` · reason: ${i.reason}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
      {q.data && q.data.length >= limit && (
        <Button variant="outline" size="sm" onClick={() => setLimit((l) => Math.min(500, l + 100))} disabled={limit >= 500}>
          Show more
        </Button>
      )}
    </PageContainer>
  );
}
