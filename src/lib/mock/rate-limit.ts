/*
 * Sliding-window attempt limiter for the simulated public endpoints.
 *
 * NOT PRODUCTION SECURITY. It runs in the visitor's own browser and keeps its
 * counts in localStorage, which the visitor can clear. It models the limits a
 * real tracking API must enforce server-side (per AWB, per phone, per client),
 * so the UI is built to handle a "too many attempts" answer.
 */

export interface RateLimitRule {
  /** Attempts allowed inside the window. */
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Milliseconds until the oldest counted attempt leaves the window (0 when allowed). */
  retryAfterMs: number;
}

export const RATE_LIMITS = {
  /** Tries of one AWB with any last-four digits. */
  awbLookupPerAwb: { limit: 5, windowMs: 15 * 60_000 },
  /** AWB tries from this browser, across all AWBs. */
  awbLookupPerClient: { limit: 20, windowMs: 15 * 60_000 },
  /** Codes sent to one phone number. */
  otpSendPerPhone: { limit: 3, windowMs: 10 * 60_000 },
  /** Code requests from this browser, across all numbers. */
  otpSendPerClient: { limit: 10, windowMs: 10 * 60_000 },
  /** Tracking links that matched nothing. Slows down guessing tokens. */
  unknownToken: { limit: 10, windowMs: 10 * 60_000 },
  /** Problem reports from this browser. */
  reportPerClient: { limit: 5, windowMs: 60 * 60_000 },
} as const satisfies Record<string, RateLimitRule>;

const STORAGE_KEY = "synegrow-rate-limits";
const memory = new Map<string, number[]>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function load(): Map<string, number[]> {
  const store = storage();
  if (!store) return memory;
  try {
    const raw = store.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const map = new Map<string, number[]>();
    if (parsed && typeof parsed === "object") {
      for (const [key, value] of Object.entries(parsed)) {
        if (Array.isArray(value)) map.set(key, value.filter((n): n is number => typeof n === "number"));
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function save(map: Map<string, number[]>): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(map)));
  } catch {
    // Storage full or blocked: the in-memory counts still apply for this page.
  }
}

function recent(map: Map<string, number[]>, key: string, rule: RateLimitRule, now: number): number[] {
  return (map.get(key) ?? []).filter((t) => t > now - rule.windowMs && t <= now + 60_000);
}

/** Whether one more attempt is allowed. Does not count the attempt. */
export function checkRateLimit(key: string, rule: RateLimitRule, now: number = Date.now()): RateLimitResult {
  const hits = recent(load(), key, rule, now);
  if (hits.length < rule.limit) return { allowed: true, retryAfterMs: 0 };
  const oldest = Math.min(...hits);
  return { allowed: false, retryAfterMs: Math.max(0, oldest + rule.windowMs - now) };
}

/** Counts an attempt. */
export function recordAttempt(key: string, rule: RateLimitRule, now: number = Date.now()): void {
  const map = load();
  const hits = recent(map, key, rule, now);
  hits.push(now);
  map.set(key, hits);
  // Drop keys whose attempts have all expired, so storage stays small.
  for (const [k, v] of map) if (v.every((t) => t <= now - 24 * 60 * 60_000)) map.delete(k);
  save(map);
}

/** Checks and, if allowed, counts in one step. */
export function consumeAttempt(key: string, rule: RateLimitRule, now: number = Date.now()): RateLimitResult {
  const result = checkRateLimit(key, rule, now);
  if (result.allowed) recordAttempt(key, rule, now);
  return result;
}

/** Test and demo-reset helper. */
export function resetRateLimits(): void {
  memory.clear();
  storage()?.removeItem(STORAGE_KEY);
}
