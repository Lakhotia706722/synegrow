import { HttpResponse } from "msw";
import { getById } from "@/lib/mock/db";
import { validateToken } from "@/features/auth/service";
import { type ApiError, type ApiResponse, type Permission, hasPermission } from "@/lib/types";
import { type ActionCaller } from "@/features/orders/actions";

/*
 * Request authorization for the simulated backend.
 *
 * NOT PRODUCTION SECURITY. Release 1 has no server: these handlers run in the
 * user's own browser, the session token is unsigned base64 JSON, and every
 * record sits in IndexedDB where DevTools can read and edit it. The checks
 * below model the rules a real API must enforce (who may read or change what),
 * so the UI is built against them and the tests can prove them. A real backend
 * must re-implement them server-side with signed sessions.
 */

export function ok<T>(data: T): ApiResponse<T> {
  return { success: true, data };
}

export function err(code: string, message: string, status: number, details?: Record<string, string[]>): Response {
  const body: ApiError = { success: false, error: { code, message, details } };
  return HttpResponse.json(body, { status });
}

/** Resolves the signed-in user from `Authorization: Bearer <token>`, or returns an error response. */
export async function requireCaller(request: Request, permission?: Permission): Promise<ActionCaller | Response> {
  const header = request.headers.get("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const decoded = token ? validateToken(token) : null;
  if (!decoded) return err("UNAUTHORIZED", "Sign in to continue", 401);

  // Read the stored user so a role or link changed since sign-in takes effect.
  const user = await getById("users", decoded.userId);
  if (!user) return err("UNAUTHORIZED", "Your session is no longer valid", 401);

  if (permission && !hasPermission(user.role, permission)) {
    return err("FORBIDDEN", "You don't have access to this", 403);
  }
  return { userId: user.id, role: user.role, merchantId: user.merchantId, riderId: user.riderId };
}

/** Parses a JSON body; returns undefined for an empty or malformed body. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Zod issues → `{ "path.to.field": ["message"] }`. */
export function issueDetails(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "_";
    (details[key] ??= []).push(issue.message);
  }
  return details;
}
