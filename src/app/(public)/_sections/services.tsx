import { SERVICE_CONFIGS } from "@/lib/types";
import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { TiltCard } from "@/components/motion/tilt-card";
import { Zap, Clock, CalendarDays, Bike } from "lucide-react";
import { cn } from "@/lib/utils";
import { AmbientBackdrop, TIER_TONES } from "@/components/visuals";

const SERVICE_DATA = [
  {
    config: SERVICE_CONFIGS.instant,
    icon: Zap,
    description: "Ultra-fast delivery within your city. Ideal for time-sensitive orders and premium customer experiences.",
    highlight: true,
  },
  {
    config: SERVICE_CONFIGS.sameDay,
    icon: Clock,
    description: "Order before 1 PM, delivered the same day. Perfect balance of speed and cost for intra-city shipments.",
    highlight: false,
  },
  {
    config: SERVICE_CONFIGS.nextDay,
    icon: CalendarDays,
    description: "Reliable next-day delivery across our entire network. The broadest coverage at the most competitive rates.",
    highlight: false,
  },
  {
    config: SERVICE_CONFIGS.onDemand,
    icon: Bike,
    description: "Book a courier instantly for any pickup and drop. Real-time tracking with vehicle selection and fare estimates.",
    highlight: false,
  },
] as const;

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(0)}`;
}

function formatMinutes(minutes: number): string {
  if (minutes < 120) return `${minutes} min`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} hours`;
  return `${Math.round(minutes / 1440)} day`;
}

export function ServicesSection() {
  return (
    <section id="services" className="relative overflow-hidden py-24 md:py-32">
      <AmbientBackdrop tone="soft" grid={false} />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Every Speed Your Business Needs
            </h2>
            <p className="mt-4 text-muted-foreground">
              Four delivery tiers designed for D2C brands — from 60-minute instant to reliable next-day, all with live tracking.
            </p>
          </div>
        </Reveal>

        <Stagger className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICE_DATA.map(({ config, icon: Icon, description, highlight }) => {
            const tone = TIER_TONES[config.type];
            return (
              <StaggerItem key={config.type} className="h-full">
                <TiltCard className="h-full">
                  <div
                    className={cn(
                      "group relative flex h-full flex-col overflow-hidden rounded-2xl p-6 shadow-sm transition-shadow duration-200 hover:shadow-[0_18px_40px_-20px_var(--glow-primary)]",
                      highlight ? "border-gradient-accent" : cn("border bg-card", tone.border),
                    )}
                  >
                    {/* Tier tint and a faint route sketch, decorative only. */}
                    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 opacity-70", tone.surface)} />
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 200 80"
                      className={cn("pointer-events-none absolute -right-6 -bottom-2 h-24 w-52 opacity-25", tone.text)}
                    >
                      <path d="M4 70 C 50 70, 60 20, 110 24 S 170 60, 196 10" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 6" strokeLinecap="round" />
                      <circle cx="196" cy="10" r="4" fill="currentColor" />
                    </svg>
                    {highlight && (
                      <span className="absolute top-3 right-4 z-10 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground shadow-[0_0_16px_-4px_var(--glow-accent)]">
                        Flagship
                      </span>
                    )}
                    <div
                      className={cn(
                        "relative flex size-11 items-center justify-center rounded-xl border border-current/20 bg-background/60 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 motion-reduce:transform-none",
                        tone.text,
                      )}
                    >
                      <Icon className="size-5" />
                    </div>
                    <h3 className="relative mt-4 font-heading text-lg font-semibold">{config.label}</h3>
                    <p className="relative mt-2 flex-1 text-sm text-muted-foreground leading-relaxed">
                      {description}
                    </p>
                    <div className="relative mt-4 flex items-baseline justify-between border-t border-border/50 pt-4">
                      <span className="text-sm text-muted-foreground">
                        From <span className={cn("font-heading text-base font-semibold", tone.text)}>{formatPaise(config.basePricePaise)}</span>
                      </span>
                      <span className="rounded-full bg-background/60 px-2 py-0.5 text-xs text-muted-foreground">
                        ~{formatMinutes(config.estimatedMinutes)}
                      </span>
                    </div>
                  </div>
                </TiltCard>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
