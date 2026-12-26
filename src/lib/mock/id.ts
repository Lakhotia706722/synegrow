import { type SeededRng } from "./random";

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function randomString(rng: SeededRng, length: number): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += rng.pick([...CHARS]);
  }
  return result;
}

export type IdPrefix = "ORD" | "MER" | "RDR" | "HUB" | "ZON" | "NTF" | "TRK" | "USR" | "AUD";

/** Deterministic ID for seed data. Never use for records created at runtime. */
export function generateId(rng: SeededRng, prefix: IdPrefix, length = 6): string {
  return `${prefix}-${randomString(rng, length)}`;
}

/** Deterministic AWB for seed data. */
export function generateAwb(rng: SeededRng): string {
  let digits = "";
  for (let i = 0; i < 10; i++) {
    digits += rng.int(0, 9).toString();
  }
  return `SYN${digits}`;
}

// ── Runtime identifiers ──────────────────────────────────────────────────────
// Records created while the app runs use the platform CSPRNG. Module-level
// counters must not be used: they restart on every page load and IndexedDB
// `put` would silently overwrite the earlier record with the same key.

function secureBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/** Uniform random string over `alphabet` (rejection sampling avoids modulo bias). */
export function secureRandomString(length: number, alphabet: string = CHARS): string {
  const limit = 256 - (256 % alphabet.length);
  let out = "";
  while (out.length < length) {
    for (const byte of secureBytes(length * 2)) {
      if (byte < limit) out += alphabet[byte % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}

/** Runtime record ID, e.g. `ORD-7K2M9QX4PL` (36^10 ≈ 3.7 × 10^15 values). */
export function newId(prefix: IdPrefix, length = 10): string {
  return `${prefix}-${secureRandomString(length)}`;
}

/** Runtime AWB: `SYN` + 10 random digits. Callers must still check uniqueness. */
export function newAwb(): string {
  return `SYN${secureRandomString(10, "0123456789")}`;
}

/** Public tracking token: 128 random bits as 32 lowercase hex characters. */
export function newTrackingToken(): string {
  return Array.from(secureBytes(16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 4-digit one-time code for pickup or delivery confirmation. */
export function newOtp(): string {
  return secureRandomString(4, "0123456789");
}
