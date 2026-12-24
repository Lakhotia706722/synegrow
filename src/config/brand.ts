/**
 * Central brand configuration for Synegrow Instant.
 *
 * Product name, theme tokens, typography and shape language are defined here.
 * UI code must read these values (or the CSS variables they feed) instead of
 * hardcoding brand decisions. The final logo and full brand identity are still
 * open per the PRD; indigo (#4F46E5) is the placeholder primary until then.
 */

export const brand = {
  name: "Synegrow Instant",
  shortName: "Synegrow",
  tagline: "60-minute delivery for D2C brands",
  description:
    "End-to-end logistics and delivery management for D2C brands: instant, same-day and next-day delivery with live tracking.",
  logo: {
    /** Placeholder until the final logo ships; do not build brand lockups around it. */
    wordmark: "Synegrow",
    icon: null,
  },
  colors: {
    /** Dark app background. */
    backgroundDark: "#0B0B23",
    /** Light theme surface. */
    backgroundLight: "#FFFFFF",
    /** Placeholder primary (indigo) until final brand identity is decided. */
    primary: "#4F46E5",
    /** Speed accent; use primarily on dark backgrounds. */
    accent: "#C6F432",
    success: "#16A34A",
    warning: "#F59E0B",
    danger: "#DC2626",
  },
  typography: {
    /** Sora for headings, Inter for body. Loaded via next/font in the root layout. */
    heading: { fontFamily: "Sora", cssVariable: "--font-sora" },
    body: { fontFamily: "Inter", cssVariable: "--font-inter" },
  },
  radii: {
    /** Card surfaces. */
    card: "16px",
    /** Buttons, inputs and other controls. */
    control: "10px",
  },
  /** All spacing derives from a 4px grid. */
  spacingGrid: 4,
  themes: ["light", "dark"] as const,
  /** Analytics and financial figures always render with tabular numerals. */
  numericFontFeature: "tabular-nums",
} as const;

export type ThemeName = (typeof brand.themes)[number];

/** Canonical Next.js metadata derived from the brand config. */
export const siteMetadata = {
  title: {
    default: brand.name,
    template: `%s | ${brand.name}`,
  },
  description: brand.description,
  applicationName: brand.name,
} as const;
