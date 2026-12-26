"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Settings, Users } from "lucide-react";
import { useAuthStore } from "@/stores/auth";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { RoleSwitcher } from "./role-switcher";
import { getSettingsHref } from "./app-sidebar";

export function ProfileMenu() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);

  if (!user) return null;
  const settingsHref = getSettingsHref(user.role);

  function handleLogout() {
    logout();
    router.push("/login");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1.5" />}>
          <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {user.name.charAt(0).toUpperCase()}
          </span>
          <span className="hidden sm:inline text-xs font-medium">{user.name.split(" ")[0]}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">{user.name}</span>
                <span className="text-xs text-muted-foreground">{user.email}</span>
                <Badge variant="outline" className="mt-1 w-fit text-[10px] h-4">{user.role}</Badge>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {settingsHref && (
              <DropdownMenuItem onClick={() => router.push(settingsHref)}>
                <Settings className="size-4" />
                Settings
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setRoleSwitcherOpen(true)}>
              <Users className="size-4" />
              Switch Account
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={handleLogout}>
            <LogOut className="size-4" />
            Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <RoleSwitcher open={roleSwitcherOpen} onOpenChange={setRoleSwitcherOpen} />
    </>
  );
}
