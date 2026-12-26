import { describe, it, expect } from "vitest";
import { hasPermission, canAccessRoute, getRedirectForRole, ROLE_CONFIGS } from "@/lib/types";

describe("ROLE_CONFIGS", () => {
  it("defines configs for all four roles", () => {
    expect(ROLE_CONFIGS.merchant).toBeDefined();
    expect(ROLE_CONFIGS.admin).toBeDefined();
    expect(ROLE_CONFIGS.rider).toBeDefined();
    expect(ROLE_CONFIGS.customer).toBeDefined();
  });

  it("each role has a redirect path", () => {
    expect(ROLE_CONFIGS.merchant.redirectTo).toBe("/merchant");
    expect(ROLE_CONFIGS.admin.redirectTo).toBe("/admin");
    expect(ROLE_CONFIGS.rider.redirectTo).toBe("/rider");
    expect(ROLE_CONFIGS.customer.redirectTo).toBe("/track");
  });
});

describe("hasPermission", () => {
  it("merchant has orders:read", () => {
    expect(hasPermission("merchant", "orders:read")).toBe(true);
  });

  it("merchant does not have admin:platform", () => {
    expect(hasPermission("merchant", "admin:platform")).toBe(false);
  });

  it("admin has admin:platform", () => {
    expect(hasPermission("admin", "admin:platform")).toBe(true);
  });

  it("rider has rider:tasks", () => {
    expect(hasPermission("rider", "rider:tasks")).toBe(true);
  });

  it("rider does not have orders:write", () => {
    expect(hasPermission("rider", "orders:write")).toBe(false);
  });

  it("customer has no permissions", () => {
    expect(hasPermission("customer", "orders:read")).toBe(false);
  });
});

describe("canAccessRoute", () => {
  it("merchant can access /merchant", () => {
    expect(canAccessRoute("merchant", "/merchant")).toBe(true);
  });

  it("merchant can access /merchant/orders", () => {
    expect(canAccessRoute("merchant", "/merchant/orders")).toBe(true);
  });

  it("merchant cannot access /admin", () => {
    expect(canAccessRoute("merchant", "/admin")).toBe(false);
  });

  it("admin can access /admin", () => {
    expect(canAccessRoute("admin", "/admin")).toBe(true);
  });

  it("rider can access /rider", () => {
    expect(canAccessRoute("rider", "/rider")).toBe(true);
  });

  it("rider cannot access /merchant", () => {
    expect(canAccessRoute("rider", "/merchant")).toBe(false);
  });
});

describe("getRedirectForRole", () => {
  it("returns correct redirects", () => {
    expect(getRedirectForRole("merchant")).toBe("/merchant");
    expect(getRedirectForRole("admin")).toBe("/admin");
    expect(getRedirectForRole("rider")).toBe("/rider");
    expect(getRedirectForRole("customer")).toBe("/track");
  });
});
