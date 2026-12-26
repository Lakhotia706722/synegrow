import { type DeliveryCodeSession, type OtpChallenge, type OtpPurpose } from "@/lib/types";
import { DEMO_MODE } from "@/config/demo";
import { secureRandomString } from "./id";

/*
 * Customer mobile verification for the simulated public tracking endpoints.
 *
 * NOT PRODUCTION SECURITY. Release 1 sends no SMS. A real backend would text
 * the code; here, in demo mode only, the "sent" message is put in a demo
 * outbox that the tracking pages can show in a clearly labelled panel. Codes
 * are never logged, never put in a URL and never returned by an endpoint.
 *
 * State is held in memory for the tab that runs the mock API: a reload drops
 * every pending code and every verified session, which simply means the
 * customer verifies again.
 */

const MINUTE = 60_000;
export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 5 * MINUTE;
export const OTP_RESEND_MS = 30_000;
export const OTP_MAX_ATTEMPTS = 5;
export const DELIVERY_SESSION_TTL_MS = 10 * MINUTE;

interface Challenge {
  id: string;
  purpose: OtpPurpose;
  phone: string;
  /** delivery_code only: the tracking token the code was asked for. */
  token?: string;
  code: string;
  expiresAt: number;
  attemptsLeft: number;
  /**
   * False when the number isn't on file (or doesn't match the shipment). The
   * caller gets the same answer either way, but no code is ever sent, so the
   * challenge can't be passed.
   */
  eligible: boolean;
}

interface Session {
  token: string;
  phone: string;
  expiresAt: number;
}

const challenges = new Map<string, Challenge>();
const sessions = new Map<string, Session>();

/** "+919876501234" → "+91 ••••••1234". */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  return `+91 ••••••${last4}`;
}

function prune(now: number): void {
  for (const [id, c] of challenges) if (c.expiresAt <= now) challenges.delete(id);
  for (const [id, s] of sessions) if (s.expiresAt <= now) sessions.delete(id);
}

export function createChallenge(params: {
  purpose: OtpPurpose;
  phone: string;
  token?: string;
  eligible: boolean;
  now?: number;
}): OtpChallenge {
  const now = params.now ?? Date.now();
  prune(now);
  const challenge: Challenge = {
    id: secureRandomString(24),
    purpose: params.purpose,
    phone: params.phone,
    token: params.token,
    code: secureRandomString(OTP_LENGTH, "0123456789"),
    expiresAt: now + OTP_TTL_MS,
    attemptsLeft: OTP_MAX_ATTEMPTS,
    eligible: params.eligible,
  };
  challenges.set(challenge.id, challenge);
  if (challenge.eligible) deliverToDemoOutbox(challenge, now);
  return {
    challengeId: challenge.id,
    maskedPhone: maskPhone(params.phone),
    expiresAt: new Date(challenge.expiresAt).toISOString(),
    resendAfter: new Date(now + OTP_RESEND_MS).toISOString(),
  };
}

export type VerifyResult =
  | { ok: true; purpose: OtpPurpose; phone: string; token?: string }
  | { ok: false; reason: "invalid" | "expired" | "locked"; attemptsLeft: number };

/**
 * Checks a code. A challenge is single-use: it is removed on success, after
 * the last failed attempt, and once expired.
 */
export function verifyChallenge(challengeId: string, code: string, now: number = Date.now()): VerifyResult {
  const challenge = challenges.get(challengeId);
  if (!challenge) return { ok: false, reason: "expired", attemptsLeft: 0 };
  if (challenge.expiresAt <= now) {
    challenges.delete(challengeId);
    return { ok: false, reason: "expired", attemptsLeft: 0 };
  }
  if (challenge.eligible && timingSafeEqual(challenge.code, code)) {
    challenges.delete(challengeId);
    return { ok: true, purpose: challenge.purpose, phone: challenge.phone, token: challenge.token };
  }
  challenge.attemptsLeft -= 1;
  if (challenge.attemptsLeft <= 0) {
    challenges.delete(challengeId);
    return { ok: false, reason: "locked", attemptsLeft: 0 };
  }
  return { ok: false, reason: "invalid", attemptsLeft: challenge.attemptsLeft };
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A short-lived permission to read one shipment's delivery code. */
export function createDeliverySession(token: string, phone: string, now: number = Date.now()): DeliveryCodeSession {
  prune(now);
  const sessionToken = secureRandomString(32);
  const expiresAt = now + DELIVERY_SESSION_TTL_MS;
  sessions.set(sessionToken, { token, phone, expiresAt });
  return { sessionToken, expiresAt: new Date(expiresAt).toISOString() };
}

/** The session is valid, unexpired and was issued for this tracking token. */
export function checkDeliverySession(
  sessionToken: string,
  token: string,
  now: number = Date.now(),
): { phone: string; expiresAt: number } | undefined {
  const session = sessions.get(sessionToken);
  if (!session) return undefined;
  if (session.expiresAt <= now) {
    sessions.delete(sessionToken);
    return undefined;
  }
  return session.token === token ? { phone: session.phone, expiresAt: session.expiresAt } : undefined;
}

// ── Demo SMS outbox ─────────────────────────────────────────────────────────
// Stands in for the customer's phone. Only filled in demo mode.

export interface DemoSms {
  id: string;
  maskedPhone: string;
  code: string;
  purpose: OtpPurpose;
  sentAt: string;
}

const outbox: DemoSms[] = [];
const listeners = new Set<() => void>();
let outboxSnapshot: readonly DemoSms[] = [];

function deliverToDemoOutbox(challenge: Challenge, now: number): void {
  if (!DEMO_MODE) return;
  outbox.unshift({
    id: challenge.id,
    maskedPhone: maskPhone(challenge.phone),
    code: challenge.code,
    purpose: challenge.purpose,
    sentAt: new Date(now).toISOString(),
  });
  outbox.length = Math.min(outbox.length, 5);
  outboxSnapshot = [...outbox];
  for (const l of listeners) l();
}

export function getDemoOutbox(): readonly DemoSms[] {
  return outboxSnapshot;
}

export function subscribeDemoOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test and demo-reset helper. */
export function resetCustomerVerification(): void {
  challenges.clear();
  sessions.clear();
  outbox.length = 0;
  outboxSnapshot = [];
  for (const l of listeners) l();
}
