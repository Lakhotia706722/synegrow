"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { AnalyticsFilterBar } from "@/components/shared/analytics-filters";
import { useAnalyticsFilters } from "@/hooks/use-analytics-filters";
import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Overview", href: "/merchant/analytics" },
  { label: "Delivery performance", href: "/merchant/analytics/performance" },
  { label: "Revenue", href: "/merchant/analytics/revenue" },
  { label: "Geography", href: "/merchant/analytics/geographic" },
  { label: "Riders", href: "/merchant/analytics/riders" },
] as const;

export function AnalyticsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { filters, setFilters, queryString } = useAnalyticsFilters();
  const merchantId = useAuthStore((s) => s.user?.merchantId);
  const suffix = queryString ? `?${queryString}` : "";
  const isOverview = pathname === "/merchant/analytics";

  return (
    <PageContainer
      title="Analytics"
      description="Delivery, revenue and coverage insights for your orders."
      actions={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
          <FlaskConical className="size-3.5" aria-hidden />
          Computed from simulated demo orders
        </span>
      }
    >
      <nav aria-label="Analytics sections" className="-mx-1 overflow-x-auto px-1">
        <ul className="flex min-w-max gap-1 border-b border-border">
          {TABS.map((tab) => {
            const active = pathname === tab.href;
            return (
              <li key={tab.href}>
                <Link
                  href={`${tab.href}${suffix}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "-mb-px inline-flex h-9 items-center border-b-2 px-3 text-sm transition-colors duration-200",
                    active
                      ? "border-primary font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <AnalyticsFilterBar filters={filters} onChange={setFilters} hideCompare={!isOverview} />

      {merchantId ? (
        children
      ) : (
        <p className="rounded-[10px] border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Analytics are available once your account is linked to a merchant.
        </p>
      )}
    </PageContainer>
  );
}
