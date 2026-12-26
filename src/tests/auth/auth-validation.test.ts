import { describe, it, expect } from "vitest";
import {
  loginSchema,
  signupSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";

describe("loginSchema", () => {
  it("accepts valid credentials", () => {
    const result = loginSchema.safeParse({ email: "test@example.com", password: "Test@1234" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid email", () => {
    const result = loginSchema.safeParse({ email: "not-an-email", password: "Test@1234" });
    expect(result.success).toBe(false);
  });

  it("rejects empty password", () => {
    const result = loginSchema.safeParse({ email: "test@example.com", password: "" });
    expect(result.success).toBe(false);
  });

  it("rejects empty fields", () => {
    const result = loginSchema.safeParse({ email: "", password: "" });
    expect(result.success).toBe(false);
  });
});

describe("signupSchema", () => {
  const validData = {
    name: "Test User",
    email: "test@example.com",
    phone: "+919876543210",
    password: "Test@1234",
    confirmPassword: "Test@1234",
    role: "merchant" as const,
  };

  it("accepts valid data", () => {
    const result = signupSchema.safeParse(validData);
    expect(result.success).toBe(true);
  });

  it("rejects mismatched passwords", () => {
    const result = signupSchema.safeParse({ ...validData, confirmPassword: "Different@1234" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid phone format", () => {
    const result = signupSchema.safeParse({ ...validData, phone: "1234567890" });
    expect(result.success).toBe(false);
  });

  it("rejects phone without +91 prefix", () => {
    const result = signupSchema.safeParse({ ...validData, phone: "+12345678901" });
    expect(result.success).toBe(false);
  });

  it("rejects weak password (no special char)", () => {
    const result = signupSchema.safeParse({ ...validData, password: "Test1234x", confirmPassword: "Test1234x" });
    expect(result.success).toBe(false);
  });

  it("rejects weak password (no number)", () => {
    const result = signupSchema.safeParse({ ...validData, password: "Test@abcd", confirmPassword: "Test@abcd" });
    expect(result.success).toBe(false);
  });

  it("accepts both merchant and rider roles", () => {
    expect(signupSchema.safeParse({ ...validData, role: "merchant" }).success).toBe(true);
    expect(signupSchema.safeParse({ ...validData, role: "rider" }).success).toBe(true);
  });

  it("rejects admin role", () => {
    const result = signupSchema.safeParse({ ...validData, role: "admin" });
    expect(result.success).toBe(false);
  });
});

describe("forgotPasswordSchema", () => {
  it("accepts valid email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "test@example.com" }).success).toBe(true);
  });

  it("rejects invalid email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "invalid" }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepts valid data", () => {
    const result = resetPasswordSchema.safeParse({
      token: "abc123",
      newPassword: "NewPass@123",
      confirmPassword: "NewPass@123",
    });
    expect(result.success).toBe(true);
  });

  it("rejects mismatched passwords", () => {
    const result = resetPasswordSchema.safeParse({
      token: "abc123",
      newPassword: "NewPass@123",
      confirmPassword: "Different@123",
    });
    expect(result.success).toBe(false);
  });
});
