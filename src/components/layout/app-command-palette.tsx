"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { toggleTheme } from "@/components/shared/theme-toggle";
import { useRouter } from "next/navigation";
import { LogOut, Sun } from "lucide-react";
import { CommandPalette } from "@/components/motion/command-palette";
import { useAuthStore } from "@/stores/auth";
import { getNavForRole } from "./app-sidebar";

export function AppCommandPalette() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = useCallback(() => {
    logout();
    router.push("/login");
  }, [logout, router]);


  const groups = useMemo(() => {
    if (!user) return [];

    const navItems = getNavForRole(user.role);
    const navGroup = {
      heading: "Navigation",
      items: navItems.map((item) => ({
        label: `Go to ${item.label}`,
        icon: item.icon,
        onSelect: () => router.push(item.href),
      })),
    };

    const actionGroup = {
      heading: "Actions",
      items: [
        {
          label: "Toggle Theme",
          icon: Sun,
          onSelect: toggleTheme,
          shortcut: "⌘+T",
        },
        {
          label: "Logout",
          icon: LogOut,
          onSelect: handleLogout,
        },
      ],
    };

    return [navGroup, actionGroup];
  }, [user, router, handleLogout]);

  return <CommandPalette open={open} onOpenChange={setOpen} groups={groups} />;
}
