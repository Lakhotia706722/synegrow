import type { ServiceType } from "@/lib/types";

/**
 * One colour per delivery tier, shared by the landing page, pricing and the
 * booking funnel so a tier always reads the same. Classes only use tokens.
 */
export interface TierTone {
  /** Foreground colour for icons, prices and labels. */
  text: string;
  /** Soft tinted surface. */
  surface: string;
  /** Border at rest. */
  border: string;
  /** Selected/hover ring. */
  ring: string;
  /** Solid colour for bars and dots. */
  solid: string;
}

export const TIER_TONES: Record<ServiceType, TierTone> = {
  instant: {
    text: "text-lime-ink",
    surface: "bg-surface-lime",
    border: "border-accent/40",
    ring: "ring-accent/60",
    solid: "bg-accent",
  },
  sameDay: {
    text: "text-primary",
    surface: "bg-surface-indigo",
    border: "border-primary/30",
    ring: "ring-primary/60",
    solid: "bg-primary",
  },
  nextDay: {
    text: "text-electric",
    surface: "bg-surface-electric",
    border: "border-electric/30",
    ring: "ring-electric/60",
    solid: "bg-electric",
  },
  onDemand: {
    text: "text-violet",
    surface: "bg-surface-violet",
    border: "border-violet/30",
    ring: "ring-violet/60",
    solid: "bg-violet",
  },
};
