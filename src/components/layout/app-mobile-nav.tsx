"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { type UserRole } from "@/lib/types";
import { getNavForRole } from "./app-sidebar";

interface AppMobileNavProps {
  role: UserRole;
}

export function AppMobileNav({ role }: AppMobileNavProps) {
  const pathname = usePathname();
  const allItems = getNavForRole(role);
  const items = allItems.slice(0, 5);

  function isActive(href: string) {
    const basePath = `/${role === "merchant" ? "merchant" : role}`;
    if (href === basePath) return pathname === href;
    return pathname.startsWith(href);
  }

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 flex h-14 items-center justify-around border-t border-border bg-background lg:hidden"
      aria-label="Mobile navigation"
    >
      {items.map((item) => {
        const active = isActive(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center gap-0.5 px-3 py-1.5 text-[10px] font-medium transition-colors",
              active ? "text-primary" : "text-muted-foreground"
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="size-5" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
