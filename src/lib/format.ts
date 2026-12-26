export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function formatPercentage(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-IN");
}

export function formatDateShort(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Compact Indian-unit currency for chart axes: ₹950, ₹12.5K, ₹3.2L, ₹1.1Cr. */
export function formatPaiseCompact(paise: number): string {
  const rupees = paise / 100;
  const abs = Math.abs(rupees);
  const trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  if (abs >= 1e7) return `₹${trim(rupees / 1e7)}Cr`;
  if (abs >= 1e5) return `₹${trim(rupees / 1e5)}L`;
  if (abs >= 1e3) return `₹${trim(rupees / 1e3)}K`;
  return `₹${Math.round(rupees)}`;
}

/** ISO instant → yyyy-mm-dd in browser-local time. */
export function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Label for a yyyy-mm-dd bucket key. Weekly buckets read "w/c 22 Dec". */
export function formatBucketLabel(key: string, granularity: "day" | "week"): string {
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m || !d) return key;
  const label = new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return granularity === "week" ? `w/c ${label}` : label;
}

export function formatDateRange(from: Date, to: Date): string {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  const fromStr = from.toLocaleDateString("en-IN", opts);
  const toStr = to.toLocaleDateString("en-IN", {
    ...opts,
    year: "numeric",
  });
  return `${fromStr} – ${toStr}`;
}
