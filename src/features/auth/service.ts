import { type User, type AuthSession, type AuthToken } from "@/lib/types";
import { getAll, put } from "@/lib/mock/db";

const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;

function encodeToken(payload: AuthToken): string {
  return btoa(JSON.stringify(payload));
}

function decodeToken(token: string): AuthToken | null {
  try {
    const decoded = JSON.parse(atob(token)) as AuthToken;
    if (!decoded.userId || !decoded.role || !decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function generateToken(user: User): string {
  const payload: AuthToken = {
    userId: user.id,
    role: user.role,
    exp: Date.now() + TOKEN_EXPIRY_MS,
  };
  return encodeToken(payload);
}

export function validateToken(token: string): AuthToken | null {
  const decoded = decodeToken(token);
  if (!decoded) return null;
  if (decoded.exp < Date.now()) return null;
  return decoded;
}

function createSession(user: User, token: string): AuthSession {
  return {
    user: { ...user, password: "" },
    token,
    expiresAt: new Date(Date.now() + TOKEN_EXPIRY_MS).toISOString(),
  };
}

export async function authenticate(
  email: string,
  password: string,
): Promise<AuthSession | null> {
  const users = await getAll("users");
  const user = users.find(
    (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password,
  );
  if (!user) return null;
  const token = generateToken(user);
  return createSession(user, token);
}

/** Next USR-#### id after the highest stored one, so ids stay unique across page reloads. */
export function nextUserId(users: User[]): string {
  const highest = users.reduce((max, u) => {
    const n = Number(/^USR-(\d+)$/.exec(u.id)?.[1] ?? 0);
    return n > max ? n : max;
  }, 4);
  return `USR-${String(highest + 1).padStart(4, "0")}`;
}

export async function registerUser(data: {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: "merchant" | "rider";
}): Promise<AuthSession | null> {
  const users = await getAll("users");
  const existing = users.find(
    (u) => u.email.toLowerCase() === data.email.toLowerCase(),
  );
  if (existing) return null;

  const id = nextUserId(users);
  const newUser: User = {
    id,
    name: data.name,
    email: data.email,
    phone: data.phone,
    role: data.role,
    password: data.password,
    createdAt: new Date().toISOString(),
    onboardingComplete: false,
  };

  await put("users", newUser);

  const token = generateToken(newUser);
  return createSession(newUser, token);
}

export async function getUserByToken(token: string): Promise<User | null> {
  const decoded = validateToken(token);
  if (!decoded) return null;
  const users = await getAll("users");
  const user = users.find((u) => u.id === decoded.userId);
  return user ? { ...user, password: "" } : null;
}

const resetTokens = new Map<string, { email: string; exp: number }>();

export async function requestPasswordReset(email: string): Promise<string | null> {
  const users = await getAll("users");
  const user = users.find(
    (u) => u.email.toLowerCase() === email.toLowerCase(),
  );
  if (!user) return null;

  const resetToken = btoa(`reset-${user.id}-${Date.now()}`);
  resetTokens.set(resetToken, { email: user.email, exp: Date.now() + 3600000 });
  return resetToken;
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<boolean> {
  const entry = resetTokens.get(token);
  if (!entry || entry.exp < Date.now()) return false;

  const users = await getAll("users");
  const user = users.find(
    (u) => u.email.toLowerCase() === entry.email.toLowerCase(),
  );
  if (!user) return false;

  await put("users", { ...user, password: newPassword });
  resetTokens.delete(token);
  return true;
}

export async function refreshSession(token: string): Promise<AuthSession | null> {
  const decoded = validateToken(token);
  if (!decoded) return null;
  const users = await getAll("users");
  const user = users.find((u) => u.id === decoded.userId);
  if (!user) return null;
  const newToken = generateToken(user);
  return createSession(user, newToken);
}
