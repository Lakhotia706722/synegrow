import { SERVICE_CONFIGS } from "@/lib/types";
import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { TiltCard } from "@/components/motion/tilt-card";
import { Badge } from "@/components/ui/badge";
import { Zap, Clock, CalendarDays, Bike } from "lucide-react";
import { cn } from "@/lib/utils";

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
    <section id="services" className="py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
          {SERVICE_DATA.map(({ config, icon: Icon, description, highlight }) => (
            <StaggerItem key={config.type}>
              <TiltCard>
                <div
                  className={cn(
                    "relative flex h-full flex-col rounded-2xl border p-6 transition-colors",
                    highlight
                      ? "border-accent/40 bg-accent/5"
                      : "border-border bg-card",
                  )}
                >
                  {highlight && (
                    <Badge variant="success" className="absolute -top-2.5 right-4 bg-accent text-accent-foreground text-[10px]">
                      Flagship
                    </Badge>
                  )}
                  <div
                    className={cn(
                      "flex size-10 items-center justify-center rounded-lg",
                      highlight ? "bg-accent/20 text-accent" : "bg-primary/10 text-primary",
                    )}
                  >
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-4 font-heading text-lg font-semibold">{config.label}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground leading-relaxed">
                    {description}
                  </p>
                  <div className="mt-4 flex items-baseline justify-between border-t border-border/50 pt-4">
                    <span className="text-sm text-muted-foreground">
                      From <span className="font-semibold text-foreground">{formatPaise(config.basePricePaise)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ~{formatMinutes(config.estimatedMinutes)}
                    </span>
                  </div>
                </div>
              </TiltCard>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
