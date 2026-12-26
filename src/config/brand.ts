export const brand = {
  name: "Synegrow Instant",
  shortName: "Synegrow",
  tagline: "60-minute delivery for D2C brands",
  description:
    "End-to-end logistics and delivery management for D2C brands: instant, same-day and next-day delivery with live tracking.",
  logo: {
    wordmark: "Synegrow",
    icon: null as string | null,
  },
  colors: {
    ink: "#0B0B23",
    primary: "#4F46E5",
    accent: "#C6F432",
    success: "#16A34A",
    warning: "#F59E0B",
    danger: "#DC2626",
  },
  typography: {
    heading: { fontFamily: "Sora", cssVariable: "--font-sora" },
    body: { fontFamily: "Inter", cssVariable: "--font-inter" },
  },
  radii: {
    card: "16px",
    control: "10px",
  },
  spacingGrid: 4,
  themes: ["light", "dark"] as const,
  numericFontFeature: "tabular-nums",
} as const;

export type ThemeName = (typeof brand.themes)[number];

export const siteMetadata = {
  title: {
    default: brand.name,
    template: `%s | ${brand.name}`,
  },
  description: brand.description,
  applicationName: brand.name,
} as const;
