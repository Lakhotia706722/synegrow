import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";

export const instant = false;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <AppShell requiredRole="admin">{children}</AppShell>
    </Suspense>
  );
}
