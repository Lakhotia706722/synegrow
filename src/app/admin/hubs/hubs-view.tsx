"use client";

import Link from "next/link";
import { api } from "@/lib/api/client";
import { type AdminHubRow } from "@/lib/types";
import { useLiveQuery } from "@/hooks/use-live-query";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";

/** Read-only hubs with their riders and the shipments their riders carry. */
export default function AdminHubsPage() {
  const q = useLiveQuery<AdminHubRow[]>("admin-hubs", () => api.admin.hubs(), ["rider-updated", "order-updated", "demo-reset"]);
  const rows = q.data ?? [];
  const byCity = new Map<string, AdminHubRow[]>();
  for (const h of rows) byCity.set(h.city, [...(byCity.get(h.city) ?? []), h]);

  return (
    <PageContainer title="Hubs" description={`Read-only: ${rows.length} hubs in ${byCity.size} cities`}>
      {q.loading && !q.data ? (
        <Skeleton className="h-80 w-full" />
      ) : q.error && !q.data ? (
        <Card><CardContent className="space-y-2 p-6 text-center text-sm"><p>{q.error}</p><Button variant="outline" size="sm" onClick={q.retry}>Try again</Button></CardContent></Card>
      ) : (
        [...byCity.entries()].map(([city, hubs]) => (
          <section key={city} aria-labelledby={`city-${city}`} className="space-y-2">
            <h2 id={`city-${city}`} className="text-sm font-semibold">{city}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {hubs.map((h) => (
                <Card key={h.id}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">{h.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">{h.address}</p>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <p className="tabular-nums">
                      <span className="font-medium">{h.riders.total}</span> riders: {h.riders.available} available, {h.riders.busy} on a job, {h.riders.offline} offline
                    </p>
                    <p className="tabular-nums text-muted-foreground">
                      {h.activeShipments} shipments with this hub&apos;s riders now · capacity {h.capacity}
                    </p>
                    <p className="tabular-nums text-muted-foreground">
                      {h.totalOrders} orders to its area · {h.deliveredOrders} delivered
                      {h.totalOrders > 0 ? ` · ${h.successRate}% success` : ""}
                    </p>
                    <Link href={`/admin/riders?city=${encodeURIComponent(h.city)}&hub=${h.id}`} className="text-xs text-primary hover:underline">
                      View this hub&apos;s riders
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        ))
      )}
    </PageContainer>
  );
}
