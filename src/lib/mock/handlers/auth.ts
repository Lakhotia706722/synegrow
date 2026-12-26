import { http, HttpResponse, delay } from "msw";
import { type ApiResponse, type ApiError } from "@/lib/types";
import {
  authenticate,
  registerUser,
  getUserByToken,
  requestPasswordReset,
  resetPassword,
} from "@/features/auth/service";
import { loginSchema, signupSchema } from "@/lib/validations/auth";

function ok<T>(data: T): ApiResponse<T> {
  return { success: true, data };
}

function err(code: string, message: string, status: number, details?: Record<string, string[]>): Response {
  const body: ApiError = { success: false, error: { code, message, details } };
  return HttpResponse.json(body, { status });
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7);
}

export const authHandlers = [
  http.post("/api/auth/login", async ({ request }) => {
    await delay(200);
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return err("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const session = await authenticate(parsed.data.email, parsed.data.password);
    if (!session) {
      return err("INVALID_CREDENTIALS", "Invalid email or password", 401);
    }

    return HttpResponse.json(ok(session));
  }),

  http.post("/api/auth/signup", async ({ request }) => {
    await delay(200);
    const body = await request.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return err("VALIDATION_ERROR", "Invalid input", 400, parsed.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const session = await registerUser({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      password: parsed.data.password,
      role: parsed.data.role,
    });

    if (!session) {
      return err("EMAIL_EXISTS", "An account with this email already exists", 409);
    }

    return HttpResponse.json(ok(session), { status: 201 });
  }),

  http.get("/api/auth/me", async ({ request }) => {
    await delay(50);
    const token = extractBearerToken(request);
    if (!token) {
      return err("UNAUTHORIZED", "Authentication required", 401);
    }

    const user = await getUserByToken(token);
    if (!user) {
      return err("UNAUTHORIZED", "Invalid or expired session", 401);
    }

    return HttpResponse.json(ok(user));
  }),

  http.post("/api/auth/forgot-password", async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as { email?: string };
    if (!body.email) {
      return err("VALIDATION_ERROR", "Email is required", 400);
    }

    await requestPasswordReset(body.email);
    return HttpResponse.json(ok({ message: "If an account exists with that email, a reset link has been sent." }));
  }),

  http.post("/api/auth/reset-password", async ({ request }) => {
    await delay(200);
    const body = (await request.json()) as { token?: string; newPassword?: string };
    if (!body.token || !body.newPassword) {
      return err("VALIDATION_ERROR", "Token and new password are required", 400);
    }

    const success = await resetPassword(body.token, body.newPassword);
    if (!success) {
      return err("INVALID_TOKEN", "Invalid or expired reset token", 400);
    }

    return HttpResponse.json(ok({ message: "Password reset successfully." }));
  }),

  http.post("/api/auth/logout", async () => {
    await delay(50);
    return HttpResponse.json(ok({ message: "Logged out successfully." }));
  }),
];
