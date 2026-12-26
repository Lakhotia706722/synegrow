import { describe, it, expect } from "vitest";
import { brand, siteMetadata } from "@/config/brand";

describe("brand configuration", () => {
  it("has the correct product name", () => {
    expect(brand.name).toBe("Synegrow Instant");
  });

  it("uses indigo as the placeholder primary color", () => {
    expect(brand.colors.primary).toBe("#4F46E5");
  });

  it("defines both light and dark themes", () => {
    expect(brand.themes).toContain("light");
    expect(brand.themes).toContain("dark");
  });

  it("generates site metadata from the brand", () => {
    expect(siteMetadata.title.default).toBe(brand.name);
    expect(siteMetadata.description).toBe(brand.description);
  });
});
