import { describe, it, expect } from "vitest";
import { generateToken, validateToken } from "@/features/auth/service";
import type { User } from "@/lib/types";

const mockUser: User = {
  id: "USR-TEST",
  name: "Test User",
  email: "test@example.com",
  phone: "+919876543210",
  role: "merchant",
  password: "Test@1234",
  createdAt: "2024-01-01T00:00:00.000Z",
};

describe("generateToken", () => {
  it("produces a non-empty base64 string", () => {
    const token = generateToken(mockUser);
    expect(token).toBeTruthy();
    expect(typeof token).toBe("string");
  });

  it("contains encoded user data", () => {
    const token = generateToken(mockUser);
    const decoded = JSON.parse(atob(token));
    expect(decoded.userId).toBe("USR-TEST");
    expect(decoded.role).toBe("merchant");
    expect(decoded.exp).toBeGreaterThan(Date.now());
  });
});

describe("validateToken", () => {
  it("returns decoded token for valid token", () => {
    const token = generateToken(mockUser);
    const result = validateToken(token);
    expect(result).not.toBeNull();
    expect(result?.userId).toBe("USR-TEST");
    expect(result?.role).toBe("merchant");
  });

  it("returns null for invalid base64", () => {
    expect(validateToken("not-valid-base64!!!")).toBeNull();
  });

  it("returns null for expired token", () => {
    const payload = {
      userId: "USR-TEST",
      role: "merchant",
      exp: Date.now() - 1000,
    };
    const expiredToken = btoa(JSON.stringify(payload));
    expect(validateToken(expiredToken)).toBeNull();
  });

  it("returns null for token missing required fields", () => {
    const incomplete = btoa(JSON.stringify({ userId: "USR-TEST" }));
    expect(validateToken(incomplete)).toBeNull();
  });

  it("round-trips correctly", () => {
    const token = generateToken(mockUser);
    const decoded = validateToken(token);
    expect(decoded).toBeTruthy();
    const token2 = generateToken({ ...mockUser, id: decoded!.userId });
    const decoded2 = validateToken(token2);
    expect(decoded2?.userId).toBe(decoded?.userId);
  });
});
