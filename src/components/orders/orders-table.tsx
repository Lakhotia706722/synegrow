"use client";

import { type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/motion/skeleton";
import { cn } from "@/lib/utils";

/**
 * Controlled, presentation-only order table shared by merchant (now) and the
 * admin / rider lists (later). Data fetching, filters and the meaning of each
 * action stay with the page.
 *
 * Actions appear only when the page passes them, and only for rows their
 * `isAvailable` accepts. That is a convenience, not security: every action
 * must still go through the API, which checks the caller's role and the
 * order's state itself.
 */

export interface OrdersTableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Field name sent to the API when this column is sorted. Omit for unsortable columns. */
  sortKey?: string;
  align?: "left" | "right";
  /** Rendered as a link to `rowHref`, so each row can be opened from the keyboard. */
  primary?: boolean;
  className?: string;
}

export interface OrdersTableSort {
  by: string;
  order: "asc" | "desc";
}

export interface OrdersTableAction<T> {
  id: string;
  label: string;
  /** Whether the action applies to these rows (for bulk actions: all selected rows). */
  isAvailable: (rows: T[]) => boolean;
  onSelect: (rows: T[]) => void;
  variant?: "default" | "outline" | "destructive" | "ghost";
}

export interface OrdersTablePagination {
  page: number;
  totalPages: number;
  perPage: number;
  perPageOptions?: number[];
  onPageChange: (page: number) => void;
  onPerPageChange?: (perPage: number) => void;
}

export interface OrdersTableSelection<T> {
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  /** Rows that may be selected; defaults to all. */
  isSelectable?: (row: T) => boolean;
}

export interface OrdersTableProps<T extends { id: string }> {
  rows: T[];
  columns: OrdersTableColumn<T>[];
  /** Accessible name for the table. */
  label: string;
  loading?: boolean;
  /** When set, replaces the rows with an error message and an optional retry. */
  error?: string | null;
  onRetry?: () => void;
  /** Shown when there are no rows. */
  empty?: ReactNode;
  sort?: OrdersTableSort;
  /** Called with a column's `sortKey`; the page decides the direction. */
  onSortChange?: (sortKey: string) => void;
  pagination?: OrdersTablePagination;
  /** Omit to render no checkboxes at all. */
  selection?: OrdersTableSelection<T>;
  bulkActions?: OrdersTableAction<T>[];
  rowActions?: OrdersTableAction<T>[];
  rowHref?: (row: T) => string;
  skeletonRows?: number;
}

const INTERACTIVE = "a, button, input, select, textarea, label";

export function OrdersTable<T extends { id: string }>({
  rows,
  columns,
  label,
  loading = false,
  error,
  onRetry,
  empty,
  sort,
  onSortChange,
  pagination,
  selection,
  bulkActions = [],
  rowActions = [],
  rowHref,
  skeletonRows = 5,
}: OrdersTableProps<T>) {
  const router = useRouter();

  const selectable = selection ? rows.filter((r) => selection.isSelectable?.(r) ?? true) : [];
  const selectedRows = selection ? rows.filter((r) => selection.selected.has(r.id)) : [];
  const allSelected = selectable.length > 0 && selectable.every((r) => selection?.selected.has(r.id));
  const liveBulkActions = selectedRows.length > 0 ? bulkActions.filter((a) => a.isAvailable(selectedRows)) : [];
  const hasRowActions = rowActions.length > 0;

  function toggle(id: string) {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  }

  function toggleAll() {
    if (!selection) return;
    selection.onChange(allSelected ? new Set() : new Set(selectable.map((r) => r.id)));
  }

  function openRow(event: MouseEvent<HTMLTableRowElement>, row: T) {
    if (!rowHref) return;
    // Clicks on checkboxes, links and buttons inside the row do their own thing.
    if ((event.target as HTMLElement).closest(INTERACTIVE)) return;
    router.push(rowHref(row));
  }

  return (
    <div className="space-y-3">
      {selection && selection.selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/25 bg-gradient-to-r from-surface-indigo to-surface-violet p-3" role="region" aria-label="Selected orders">
          <span className="text-sm font-medium">{selection.selected.size} selected</span>
          {liveBulkActions.map((action) => (
            <Button key={action.id} variant={action.variant ?? "outline"} size="sm" onClick={() => action.onSelect(selectedRows)}>
              {action.label}
            </Button>
          ))}
          <Button variant="ghost" size="sm" onClick={() => selection.onChange(new Set())}>
            Deselect All
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
        {loading ? (
          <div className="space-y-3 p-4" aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`}>
            {Array.from({ length: skeletonRows }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center" role="alert">
            <p className="text-sm text-danger">{error}</p>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RotateCcw className="mr-1.5 size-3.5" />
                Try again
              </Button>
            )}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">{empty ?? <p className="text-sm text-muted-foreground">Nothing to show.</p>}</div>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm" aria-label={label}>
              <thead>
                <tr className="border-b bg-gradient-to-r from-surface-indigo via-transparent to-surface-violet text-left text-xs text-muted-foreground">
                  {selection && (
                    <th className="w-10 p-3" scope="col">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAll}
                        disabled={selectable.length === 0}
                        className="rounded"
                        aria-label={`Select all ${label.toLowerCase()}`}
                      />
                    </th>
                  )}
                  {columns.map((col) => {
                    const active = sort?.by === col.sortKey && col.sortKey !== undefined;
                    const ariaSort = active ? (sort?.order === "asc" ? "ascending" : "descending") : col.sortKey ? "none" : undefined;
                    return (
                      <th
                        key={col.id}
                        scope="col"
                        aria-sort={ariaSort}
                        className={cn("p-3 font-medium", col.align === "right" && "text-right", col.className)}
                      >
                        {col.sortKey && onSortChange ? (
                          <button
                            type="button"
                            onClick={() => onSortChange(col.sortKey!)}
                            className="cursor-pointer rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {col.header} {active && (sort?.order === "asc" ? "↑" : "↓")}
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    );
                  })}
                  {hasRowActions && (
                    <th className="p-3 text-right font-medium" scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const canSelect = selection ? (selection.isSelectable?.(row) ?? true) : false;
                  const actions = rowActions.filter((a) => a.isAvailable([row]));
                  return (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-b transition-colors duration-150 last:border-0 hover:bg-surface-indigo/60",
                        rowHref && "cursor-pointer hover:bg-surface-indigo",
                      )}
                      onClick={rowHref ? (e) => openRow(e, row) : undefined}
                    >
                      {selection && (
                        <td className="p-3">
                          {canSelect && (
                            <input
                              type="checkbox"
                              checked={selection.selected.has(row.id)}
                              onChange={() => toggle(row.id)}
                              className="rounded"
                              aria-label={`Select order ${row.id}`}
                            />
                          )}
                        </td>
                      )}
                      {columns.map((col) => (
                        <td key={col.id} className={cn("p-3", col.align === "right" && "text-right", col.className)}>
                          {col.primary && rowHref ? (
                            <Link
                              href={rowHref(row)}
                              className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {col.cell(row)}
                            </Link>
                          ) : (
                            col.cell(row)
                          )}
                        </td>
                      ))}
                      {hasRowActions && (
                        <td className="p-3 text-right">
                          <div className="flex justify-end gap-2">
                            {actions.map((action) => (
                              <Button key={action.id} size="sm" variant={action.variant ?? "outline"} onClick={() => action.onSelect([row])}>
                                {action.label}
                              </Button>
                            ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        </CardContent>
      </Card>

      {pagination && pagination.totalPages > 1 && !error && (
        <nav className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between" aria-label={`${label} pages`}>
          {pagination.onPerPageChange ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>Show</span>
              <select
                value={pagination.perPage}
                onChange={(e) => pagination.onPerPageChange?.(Number(e.target.value))}
                className="h-8 rounded border border-input bg-background px-2 text-sm"
                aria-label="Rows per page"
              >
                {(pagination.perPageOptions ?? [10, 20, 50]).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span>per page</span>
            </div>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="text-sm tabular-nums" aria-live="polite">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
