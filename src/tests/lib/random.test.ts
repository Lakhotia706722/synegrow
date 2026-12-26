import { describe, it, expect } from "vitest";
import { createRng } from "@/lib/mock/random";

describe("SeededRng", () => {
  it("produces deterministic sequences from the same seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 20; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it("produces different sequences from different seeds", () => {
    const a = createRng(1);
    const b = createRng(2);
    const vals = Array.from({ length: 5 }, () => a.next());
    const other = Array.from({ length: 5 }, () => b.next());
    expect(vals).not.toEqual(other);
  });

  it("int() returns integers in range", () => {
    const rng = createRng(100);
    for (let i = 0; i < 50; i++) {
      const val = rng.int(5, 10);
      expect(val).toBeGreaterThanOrEqual(5);
      expect(val).toBeLessThanOrEqual(10);
      expect(Number.isInteger(val)).toBe(true);
    }
  });

  it("pick() returns elements from the array", () => {
    const rng = createRng(7);
    const items = ["a", "b", "c"];
    for (let i = 0; i < 20; i++) {
      expect(items).toContain(rng.pick(items));
    }
  });

  it("shuffle() is deterministic", () => {
    const a = createRng(50);
    const b = createRng(50);
    const arr1 = a.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
    const arr2 = b.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(arr1).toEqual(arr2);
  });

  it("chance() returns boolean", () => {
    const rng = createRng(1);
    for (let i = 0; i < 20; i++) {
      expect(typeof rng.chance(0.5)).toBe("boolean");
    }
  });

  it("float() returns values in range", () => {
    const rng = createRng(3);
    for (let i = 0; i < 50; i++) {
      const val = rng.float(1.5, 3.5);
      expect(val).toBeGreaterThanOrEqual(1.5);
      expect(val).toBeLessThan(3.5);
    }
  });
});
