"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  BarChart3,
  Receipt,
  Boxes,
  Plug,
  Settings,
  Shield,
  Users,
  Bike,
  MapPin,
  ClipboardList,
  Wallet,
  UserCircle,
  PanelLeftClose,
  TriangleAlert,
  History,
  PanelLeft,
} from "lucide-react";
import { cn } from "cn";
import { brand } from "@/config/brand";
import { type UserRole } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  /**
   * The page belongs to a later phase and does not exist yet. Planned items are
   * hidden so no link leads to a 404; remove the flag once the page is built.
   */
  planned?: true;
}

const MERCHANT_NAV: NavItem[] = [
  { label: "Dashboard", href: "/merchant", icon: LayoutDashboard },
  { label: "Orders", href: "/merchant/orders", icon: Package },
  { label: "Analytics", href: "/merchant/analytics", icon: BarChart3 },
  { label: "Billing", href: "/merchant/billing", icon: Receipt, planned: true },
  { label: "Inventory", href: "/merchant/inventory", icon: Boxes, planned: true },
  { label: "Integrations", href: "/merchant/integrations", icon: Plug, planned: true },
  { label: "Settings", href: "/merchant/settings", icon: Settings },
];

const ADMIN_NAV: NavItem[] = [
  { label: "Control Tower", href: "/admin", icon: Shield },
  { label: "Orders", href: "/admin/orders", icon: Package },
  { label: "Exceptions", href: "/admin/exceptions", icon: TriangleAlert },
  { label: "Riders", href: "/admin/riders", icon: Bike },
  { label: "Merchants", href: "/admin/merchants", icon: Users },
  { label: "Hubs", href: "/admin/hubs", icon: MapPin },
  { label: "Activity", href: "/admin/activity", icon: History },
  { label: "Analytics", href: "/admin/analytics", icon: BarChart3, planned: true },
  { label: "Settings", href: "/admin/settings", icon: Settings, planned: true },
];

const RIDER_NAV: NavItem[] = [
  { label: "Tasks", href: "/rider", icon: ClipboardList },
  { label: "Earnings", href: "/rider/earnings", icon: Wallet, planned: true },
  { label: "Profile", href: "/rider/profile", icon: UserCircle, planned: true },
];

function allNavForRole(role: UserRole): NavItem[] {
  switch (role) {
    case "merchant":
      return MERCHANT_NAV;
    case "admin":
      return ADMIN_NAV;
    case "rider":
      return RIDER_NAV;
    default:
      return [];
  }
}

/** Navigation for a role, limited to pages that exist. */
export function getNavForRole(role: UserRole): NavItem[] {
  return allNavForRole(role).filter((item) => !item.planned);
}

/** Settings page for a role, or null when that role has none yet. */
export function getSettingsHref(role: UserRole): string | null {
  return getNavForRole(role).find((item) => item.label === "Settings")?.href ?? null;
}

const COLLAPSE_KEY = "synegrow-sidebar-collapsed";

interface AppSidebarProps {
  role: UserRole;
  userName?: string;
  className?: string;
}

export function AppSidebar({ role, userName, className }: AppSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(COLLAPSE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const navItems = getNavForRole(role);

  function toggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, String(next));
    } catch {
      // ignore
    }
  }

  function isActive(href: string) {
    if (href === `/${role === "merchant" ? "merchant" : role}`) {
      return pathname === href;
    }
    return pathname.startsWith(href);
  }

  return (
    <aside
      className={cn(
        "relative hidden lg:flex flex-col border-r border-border bg-sidebar bg-gradient-to-b from-surface-indigo via-transparent to-surface-violet text-sidebar-foreground transition-[width] duration-200",
        collapsed ? "w-16" : "w-56",
        className
      )}
    >
      {/* Logo */}
      <div className={cn("flex h-14 items-center border-b border-border px-3", collapsed ? "justify-center" : "gap-2")}>
        <Link href="/" className="flex items-center gap-2 font-heading text-sm font-bold text-primary">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-gradient text-primary-foreground shadow-[0_4px_14px_-4px_var(--glow-primary)]">
            <Zap className="size-4" />
          </span>
          {!collapsed && <span>{brand.name}</span>}
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-2 px-2" aria-label="Main navigation">
        <ul className="space-y-0.5">
          {navItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            const link = (
              <Link
                href={item.href}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",
                  active
                    ? "bg-gradient-to-r from-surface-indigo to-surface-violet text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                aria-current={active ? "page" : undefined}
              >
                {active && (
                  <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-1 rounded-full bg-brand-gradient" />
                )}
                <Icon className="size-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );

            if (collapsed) {
              return (
                <li key={item.href}>
                  <Tooltip>
                    <TooltipTrigger render={link} />
                    <TooltipContent side="right">{item.label}</TooltipContent>
                  </Tooltip>
                </li>
              );
            }

            return <li key={item.href}>{link}</li>;
          })}
        </ul>
      </nav>

      <Separator />

      {/* Footer */}
      <div className={cn("p-2", collapsed ? "flex justify-center" : "")}>
        {!collapsed && userName && (
          <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 mb-1">
            <div className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-medium">{userName}</p>
              <Badge variant="outline" className="mt-0.5 text-[10px] h-4">
                {role}
              </Badge>
            </div>
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleCollapse}
          className={cn("w-full", collapsed && "px-0")}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeft className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && <span className="ml-1.5 text-xs">Collapse</span>}
        </Button>
      </div>
    </aside>
  );
}

// Re-export Zap here because it's also used in the logo area
import { Zap } from "lucide-react";
