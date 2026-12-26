/** Where the auth store persists the session (see src/stores/auth.ts). */
export const SESSION_STORAGE_KEY = "synegrow-session";

/** The signed-in user's token, or null. Read on every request so sign-in and sign-out apply at once. */
export function readSessionToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown };
    return typeof parsed.token === "string" ? parsed.token : null;
  } catch {
    return null;
  }
}
