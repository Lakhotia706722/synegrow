import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { HeroSection } from "@/app/(public)/_sections/hero";
import { ServicesSection } from "@/app/(public)/_sections/services";
import { CoverageSection } from "@/app/(public)/_sections/coverage";
import { PricingSection } from "@/app/(public)/_sections/pricing";
import { FaqSection } from "@/app/(public)/_sections/faq";
import { PlatformFeaturesSection } from "@/app/(public)/_sections/platform-features";

afterEach(cleanup);

describe("Public website sections", () => {
  it("Hero renders headline and CTA", () => {
    render(<HeroSection />);
    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    expect(screen.getByText(/get started/i)).toBeDefined();
  });

  it("Services renders all 4 service cards", () => {
    render(<ServicesSection />);
    expect(screen.getAllByText("60-Minute Delivery")).toHaveLength(1);
    expect(screen.getAllByText("Same-Day Delivery")).toHaveLength(1);
    expect(screen.getAllByText("Next-Day Delivery")).toHaveLength(1);
    expect(screen.getAllByText("On-Demand Courier")).toHaveLength(1);
  });

  it("Coverage renders 8 city cards from seed data", () => {
    const { container } = render(<CoverageSection />);
    const cityHeadings = container.querySelectorAll("h3.font-heading");
    const cityNames = Array.from(cityHeadings).map((h) => h.textContent);
    expect(cityNames).toContain("Mumbai");
    expect(cityNames).toContain("Delhi");
    expect(cityNames).toContain("Bangalore");
    expect(cityNames).toContain("Ahmedabad");
    expect(cityHeadings.length).toBe(8);
  });

  it("Pricing shows all 4 service tiers with GST disclaimer", () => {
    const { container } = render(<PricingSection />);
    const tierHeadings = container.querySelectorAll("h3");
    const tierNames = Array.from(tierHeadings).map((h) => h.textContent);
    expect(tierNames).toContain("60-Minute Delivery");
    expect(tierNames).toContain("Same-Day Delivery");
    expect(tierNames).toContain("Next-Day Delivery");
    expect(tierNames).toContain("On-Demand Courier");
    expect(screen.getByText(/18% GST/i)).toBeDefined();
  });

  it("FAQ renders 9 questions in accordion", () => {
    render(<FaqSection />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBe(9);
    expect(screen.getByText(/60-minute delivery work/i)).toBeDefined();
  });

  it("Platform features renders 6 feature cards", () => {
    render(<PlatformFeaturesSection />);
    expect(screen.getByText("Merchant Dashboard")).toBeDefined();
    expect(screen.getByText("Live Tracking")).toBeDefined();
    expect(screen.getByText("Smart Analytics")).toBeDefined();
    expect(screen.getByText("Multi-Channel Orders")).toBeDefined();
    expect(screen.getByText("Automated Pricing")).toBeDefined();
    expect(screen.getByText("Notifications")).toBeDefined();
  });
});
