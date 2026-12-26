"use client";

import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
} from "react";
import { type LucideIcon, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface CommandItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  shortcut?: string;
}

interface CommandGroup {
  heading: string;
  items: CommandItem[];
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: CommandGroup[];
}

export function CommandPalette({
  open,
  onOpenChange,
  groups,
}: CommandPaletteProps) {
  const [query, setQueryRaw] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const setQuery = useCallback((q: string) => {
    setQueryRaw(q);
    setActiveIndex(0);
  }, []);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) setQueryRaw("");
      onOpenChange(next);
    },
    [onOpenChange],
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => item.label.toLowerCase().includes(q)),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);

  const flatItems = useMemo(
    () => filtered.flatMap((g) => g.items),
    [filtered],
  );

  const selectItem = useCallback(
    (item: CommandItem) => {
      handleOpenChange(false);
      item.onSelect();
    },
    [handleOpenChange],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, flatItems.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && flatItems[activeIndex]) {
        e.preventDefault();
        selectItem(flatItems[activeIndex]);
      }
    },
    [flatItems, activeIndex, selectItem],
  );

  useEffect(() => {
    const el = listRef.current?.querySelector("[data-active='true']");
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  let itemCounter = -1;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[20%] translate-y-0 sm:max-w-lg"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-1 pb-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search commands..."
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            autoFocus
          />
          <kbd className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
            Esc
          </kbd>
        </div>

        <div
          ref={listRef}
          className="max-h-64 overflow-y-auto"
          role="listbox"
        >
          {filtered.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No results found.
            </p>
          )}
          {filtered.map((group) => (
            <div key={group.heading} role="group" aria-label={group.heading}>
              <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                {group.heading}
              </p>
              {group.items.map((item) => {
                itemCounter++;
                const idx = itemCounter;
                const isActive = idx === activeIndex;
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive}
                    onClick={() => selectItem(item)}
                    onPointerMove={() => setActiveIndex(idx)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none",
                      isActive
                        ? "bg-muted text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {Icon && <Icon className="size-4 shrink-0" />}
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.shortcut && (
                      <kbd className="text-[10px] text-muted-foreground">
                        {item.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
