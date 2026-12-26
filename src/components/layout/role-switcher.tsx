"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuthStore } from "@/stores/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/mock/seed/users";
import { ROLE_CONFIGS } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface RoleSwitcherProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RoleSwitcher({ open, onOpenChange }: RoleSwitcherProps) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const login = useAuthStore((s) => s.login);
  const [switching, setSwitching] = useState<string | null>(null);

  async function handleSwitch(email: string) {
    setSwitching(email);
    logout();
    const session = await login(email, DEMO_PASSWORD);
    setSwitching(null);
    onOpenChange(false);
    if (session) {
      const redirect = ROLE_CONFIGS[session.user.role].redirectTo;
      router.push(redirect);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Switch Account</DialogTitle>
          <DialogDescription>Switch between demo accounts to explore different roles</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          {DEMO_ACCOUNTS.map((account) => {
            const isCurrent = user?.email === account.email;
            const isLoading = switching === account.email;
            return (
              <button
                key={account.email}
                onClick={() => !isCurrent && handleSwitch(account.email)}
                disabled={isCurrent || switching !== null}
                className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${
                  isCurrent
                    ? "border-primary bg-primary/5 cursor-default"
                    : "border-border hover:border-primary/50 hover:bg-muted"
                } disabled:opacity-50`}
              >
                <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {account.label.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{account.label}</span>
                    <Badge variant="outline" className="text-[10px] h-4">{account.role}</Badge>
                    {isCurrent && <Badge variant="success" className="text-[10px] h-4">Active</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{account.email}</p>
                </div>
                {isLoading && <Loader2 className="size-4 animate-spin text-primary" />}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
