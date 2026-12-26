import { describe, it, expect } from "vitest";
import { type User } from "@/lib/types";
import { DEMO_PASSWORD, generateDemoUsers, reconcileDemoUsers } from "@/lib/mock/seed/users";
import { nextUserId } from "@/features/auth/service";

const seed = generateDemoUsers("RDR-0001");

describe("reconcileDemoUsers", () => {
  it("does nothing when demo accounts are intact", () => {
    expect(reconcileDemoUsers(structuredClone(seed), seed)).toEqual([]);
  });

  it("restores a demo account whose stored password drifted", () => {
    const stored = seed.map((u) => (u.id === "USR-0001" ? { ...u, password: "old-password" } : u));
    const updates = reconcileDemoUsers(stored, seed);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ id: "USR-0001", email: "priya@demo.synegrow.com", password: DEMO_PASSWORD });
  });

  it("re-creates missing demo accounts", () => {
    const updates = reconcileDemoUsers(seed.slice(1), seed);
    expect(updates.map((u) => u.id)).toEqual(["USR-0001"]);
  });

  it("keeps profile changes such as a merchant linked during onboarding", () => {
    const stored = seed.map((u) =>
      u.id === "USR-0001" ? { ...u, password: "changed", merchantId: "MER-0042" } : u,
    );
    expect(reconcileDemoUsers(stored, seed)[0]?.merchantId).toBe("MER-0042");
  });

  it("never touches non-demo users", () => {
    const signup: User = { ...seed[0]!, id: "USR-0005", email: "new@example.com", password: "mine" };
    expect(reconcileDemoUsers([...seed, signup], seed)).toEqual([]);
  });
});

describe("nextUserId", () => {
  it("continues after the highest stored id", () => {
    const users = [...seed, { ...seed[0]!, id: "USR-0009" }];
    expect(nextUserId(users)).toBe("USR-0010");
  });

  it("starts after the demo accounts", () => {
    expect(nextUserId(seed)).toBe("USR-0005");
    expect(nextUserId([])).toBe("USR-0005");
  });
});
