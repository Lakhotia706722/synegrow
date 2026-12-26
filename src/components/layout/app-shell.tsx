"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { type UserRole, ROLE_CONFIGS } from "@/lib/types";
import { useAuthStore } from "@/stores/auth";
import { AppSidebar } from "./app-sidebar";
import { AppTopnav } from "./app-topnav";
import { AppMobileNav } from "./app-mobile-nav";
import { Breadcrumbs } from "./breadcrumbs";
import { NotificationDropdown } from "./notification-dropdown";
import { ProfileMenu } from "./profile-menu";
import {
  Sheet,
  SheetContent,
} from "@/components/ui/sheet";
import { getNavForRole } from "./app-sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { AppCommandPalette } from "./app-command-palette";

interface AppShellProps {
  requiredRole: UserRole;
  children: React.ReactNode;
}

export function AppShell({ requiredRole, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, checkSession } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }
    if (user && user.role !== requiredRole) {
      router.replace(ROLE_CONFIGS[user.role].redirectTo);
    }
  }, [isLoading, isAuthenticated, user, requiredRole, router, pathname]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated || !user || user.role !== requiredRole) {
    return null;
  }

  const navItems = getNavForRole(user.role);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppSidebar role={user.role} userName={user.name} />

      {/* Mobile sidebar sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0">
          <nav className="flex flex-col h-full pt-14" aria-label="Mobile navigation">
            <ul className="flex-1 space-y-0.5 px-2 py-2">
              {navItems.map((item) => {
                const active = pathname === item.href || (item.href !== `/${requiredRole === "merchant" ? "merchant" : requiredRole}` && pathname.startsWith(item.href));
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                        active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </SheetContent>
      </Sheet>

      <div className="flex flex-1 flex-col min-w-0">
        <AppTopnav onToggleSidebar={() => setMobileOpen(true)}>
          <NotificationDropdown />
          <ProfileMenu />
        </AppTopnav>

        <div className="px-4 py-2">
          <Breadcrumbs />
        </div>

        <main className="flex-1 overflow-y-auto pb-16 lg:pb-0">
          {children}
        </main>

        <AppMobileNav role={user.role} />
      </div>

      <AppCommandPalette />
    </div>
  );
}
