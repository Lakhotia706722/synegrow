import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { brand, siteMetadata } from "@/config/brand";
import { cn } from "@/lib/utils";

const globalsCss = readFileSync(
  path.resolve(process.cwd(), "src/app/globals.css"),
  "utf8",
);

describe("brand configuration", () => {
  it("keeps the PRD design tokens", () => {
    expect(brand.colors.backgroundDark).toBe("#0B0B23");
    expect(brand.colors.primary).toBe("#4F46E5");
    expect(brand.colors.accent).toBe("#C6F432");
    expect(brand.colors.success).toBe("#16A34A");
    expect(brand.colors.warning).toBe("#F59E0B");
    expect(brand.colors.danger).toBe("#DC2626");
  });

  it("derives site metadata from the brand", () => {
    expect(siteMetadata.title.default).toBe(brand.name);
    expect(siteMetadata.description).toBe(brand.description);
  });

  it("feeds every brand token into the global stylesheet", () => {
    for (const hex of Object.values(brand.colors)) {
      expect(globalsCss.toLowerCase()).toContain(hex.toLowerCase());
    }
    expect(globalsCss).toContain("--radius-card: 16px");
    expect(globalsCss).toContain("--radius-control: 10px");
  });
});

describe("cn utility", () => {
  it("merges conditional classes and resolves Tailwind conflicts", () => {
    expect(cn("px-4", false && "hidden", "px-6")).toBe("px-6");
  });
});
