"use client";

import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";

interface AppTopnavProps {
  onToggleSidebar?: () => void;
  children?: React.ReactNode;
}

export function AppTopnav({ onToggleSidebar, children }: AppTopnavProps) {
  return (
    <header className="flex h-14 items-center gap-2 border-b border-border bg-background px-4">
      {onToggleSidebar && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleSidebar}
          className="lg:hidden"
          aria-label="Toggle navigation"
        >
          <Menu className="size-5" />
        </Button>
      )}

      <div className="flex-1" />

      <div className="flex items-center gap-1">
        {children}
        <ThemeToggle />
      </div>
    </header>
  );
}
