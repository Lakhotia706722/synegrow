"use client";

import { AppShell } from "@/components/layout/app-shell";

export function MerchantShell({ children }: { children: React.ReactNode }) {
  return <AppShell requiredRole="merchant">{children}</AppShell>;
}
