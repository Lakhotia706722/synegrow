import { Suspense } from "react";
import { MerchantShell } from "./merchant-shell";

export const instant = false;

export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <MerchantShell>{children}</MerchantShell>
    </Suspense>
  );
}
