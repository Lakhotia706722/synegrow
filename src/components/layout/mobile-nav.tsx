"use client";

import { useState, useCallback } from "react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Menu } from "lucide-react";
import { brand } from "@/config/brand";

interface MobileNavProps {
  links: readonly { label: string; href: string }[];
}

function scrollTo(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

export function MobileNav({ links }: MobileNavProps) {
  const [open, setOpen] = useState(false);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      e.preventDefault();
      setOpen(false);
      setTimeout(() => scrollTo(href), 300);
    },
    [],
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="ghost" size="icon" aria-label="Open menu" />}
      >
        <Menu className="size-5" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetTitle className="font-heading text-lg font-semibold tracking-tight">
          {brand.shortName}
          <span className="text-primary">.</span>
        </SheetTitle>
        <nav className="mt-8 flex flex-col gap-1">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleClick(e, link.href)}
              className="rounded-lg px-3 py-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
          <div className="mt-4 border-t border-border pt-4">
            <Button
              className="w-full"
              onClick={() => {
                setOpen(false);
                setTimeout(() => scrollTo("#cta"), 300);
              }}
            >
              Get Started
            </Button>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
