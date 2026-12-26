"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";

const SEGMENT_LABELS: Record<string, string> = {
  merchant: "Dashboard",
  admin: "Control Tower",
  rider: "Tasks",
  orders: "Orders",
  analytics: "Analytics",
  billing: "Billing",
  inventory: "Inventory",
  integrations: "Integrations",
  settings: "Settings",
  merchants: "Merchants",
  riders: "Riders",
  hubs: "Hubs",
  earnings: "Earnings",
  profile: "Profile",
  notifications: "Notifications",
  exceptions: "Exceptions",
  activity: "Activity",
  tasks: "Jobs",
  tracking: "Tracking",
  new: "New",
  import: "Bulk import",
};

/** Path segments that have no page of their own, so their crumb is plain text. */
const NOT_A_PAGE = new Set(["/rider/tasks"]);

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length <= 1) return null;

  const crumbs = segments.map((seg, i) => ({
    label: SEGMENT_LABELS[seg] ?? seg.charAt(0).toUpperCase() + seg.slice(1),
    href: "/" + segments.slice(0, i + 1).join("/"),
    isLast: i === segments.length - 1,
  }));

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
      <Link href="/" className="hover:text-foreground transition-colors" aria-label="Home">
        <Home className="size-3.5" />
      </Link>
      {crumbs.map((crumb) => (
        <span key={crumb.href} className="flex items-center gap-1">
          <ChevronRight className="size-3" />
          {crumb.isLast || NOT_A_PAGE.has(crumb.href) ? (
            <span className="font-medium text-foreground">{crumb.label}</span>
          ) : (
            <Link href={crumb.href} className="hover:text-foreground transition-colors">
              {crumb.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}
