import { NextRequest, NextResponse } from "next/server";

interface TokenPayload {
  userId: string;
  role: string;
  exp: number;
}

function decodeSessionToken(token: string): TokenPayload | null {
  try {
    const decoded = JSON.parse(atob(token)) as TokenPayload;
    if (!decoded.userId || !decoded.role || !decoded.exp) return null;
    if (decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

const PROTECTED_PREFIXES = ["/merchant", "/admin", "/rider"];
const AUTH_ROUTES = ["/login", "/signup", "/forgot-password", "/reset-password", "/onboarding"];

const ROLE_ROUTE_MAP: Record<string, string> = {
  merchant: "/merchant",
  admin: "/admin",
  rider: "/rider",
  customer: "/track",
};

function getRoleRedirect(role: string): string {
  return ROLE_ROUTE_MAP[role] ?? "/";
}

export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  const isProtected = PROTECTED_PREFIXES.some((prefix) => path.startsWith(prefix));
  const isAuthRoute = AUTH_ROUTES.some((route) => path.startsWith(route));

  const sessionCookie = req.cookies.get("session")?.value;
  const session = sessionCookie ? decodeSessionToken(sessionCookie) : null;

  if (isProtected && !session) {
    const loginUrl = new URL("/login", req.nextUrl);
    loginUrl.searchParams.set("redirect", path);
    return NextResponse.redirect(loginUrl);
  }

  if (isProtected && session) {
    const allowedPrefix = ROLE_ROUTE_MAP[session.role];
    if (allowedPrefix && !path.startsWith(allowedPrefix)) {
      return NextResponse.redirect(new URL(getRoleRedirect(session.role), req.nextUrl));
    }
  }

  if (isAuthRoute && session && !path.startsWith("/onboarding")) {
    return NextResponse.redirect(new URL(getRoleRedirect(session.role), req.nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon\\.ico|mockServiceWorker\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
