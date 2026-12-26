import { describe, it, expect } from "vitest";
import { createRng } from "@/lib/mock/random";
import { generateId, generateAwb } from "@/lib/mock/id";

describe("generateId", () => {
  it("produces IDs with the correct prefix and length", () => {
    const rng = createRng(42);
    const id = generateId(rng, "ORD", 6);
    expect(id).toMatch(/^ORD-[A-Z0-9]{6}$/);
  });

  it("produces unique IDs", () => {
    const rng = createRng(42);
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(generateId(rng, "MER", 6));
    }
    expect(ids.size).toBe(100);
  });

  it("is deterministic with the same seed", () => {
    const a = createRng(10);
    const b = createRng(10);
    expect(generateId(a, "RDR", 6)).toBe(generateId(b, "RDR", 6));
  });
});

describe("generateAwb", () => {
  it("produces AWB in SYN + 10 digits format", () => {
    const rng = createRng(42);
    const awb = generateAwb(rng);
    expect(awb).toMatch(/^SYN\d{10}$/);
  });

  it("produces unique AWBs", () => {
    const rng = createRng(42);
    const awbs = new Set<string>();
    for (let i = 0; i < 100; i++) {
      awbs.add(generateAwb(rng));
    }
    expect(awbs.size).toBe(100);
  });
});
