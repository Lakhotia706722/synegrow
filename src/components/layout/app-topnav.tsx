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
    <header className="relative flex h-14 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur-md">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-primary/0 via-primary/60 to-accent/0" />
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
