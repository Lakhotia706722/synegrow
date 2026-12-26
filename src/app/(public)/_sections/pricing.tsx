"use client";

import { Reveal } from "@/components/motion/reveal";
import { Badge } from "@/components/ui/badge";
import { SERVICE_CONFIGS, type ServiceType } from "@/lib/types/service";
import { Zap, Clock, Calendar, Truck, Check } from "lucide-react";

const TIER_META: Record<
  ServiceType,
  { icon: typeof Zap; highlight: boolean; features: string[] }
> = {
  instant: {
    icon: Zap,
    highlight: true,
    features: [
      "Within 5 km radius",
      "Real-time tracking",
      "Priority rider assignment",
      "OTP-verified delivery",
    ],
  },
  sameDay: {
    icon: Clock,
    highlight: false,
    features: [
      "Up to 50 km distance",
      "Order before 1 PM",
      "Batch pickup support",
      "Delivery confirmation",
    ],
  },
  nextDay: {
    icon: Calendar,
    highlight: false,
    features: [
      "Pan-city coverage",
      "Scheduled time slots",
      "Weight up to 10 kg",
      "COD available",
    ],
  },
  onDemand: {
    icon: Truck,
    highlight: false,
    features: [
      "30 km range",
      "Instant booking",
      "Dedicated rider",
      "Live ETA updates",
    ],
  },
};

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(0)}`;
}

function formatTime(minutes: number): string {
  if (minutes < 120) return `${minutes} min`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} hours`;
  return `${Math.round(minutes / 1440)} day`;
}

const ORDER: ServiceType[] = ["instant", "sameDay", "nextDay", "onDemand"];

export function PricingSection() {
  return (
    <section id="pricing" className="py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Transparent, Competitive Pricing
            </h2>
            <p className="mt-4 text-muted-foreground">
              Simple per-shipment pricing with no hidden fees. Volume discounts available.
            </p>
          </div>
        </Reveal>

        <div className="mx-auto mt-12 grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ORDER.map((type, i) => {
            const config = SERVICE_CONFIGS[type];
            const meta = TIER_META[type];
            const Icon = meta.icon;
            return (
              <Reveal key={type} delay={i * 0.1}>
                <div
                  className={`relative flex h-full flex-col rounded-2xl border p-6 transition-transform hover:scale-[1.02] ${
                    meta.highlight
                      ? "border-accent/40 bg-accent/5"
                      : "border-border bg-card"
                  }`}
                >
                  {meta.highlight && (
                    <Badge
                      variant="success"
                      className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px]"
                    >
                      Most Popular
                    </Badge>
                  )}
                  <Icon
                    className={`mb-3 size-6 ${meta.highlight ? "text-accent" : "text-primary"}`}
                  />
                  <h3 className="font-heading text-lg font-semibold">{config.label}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Est. {formatTime(config.estimatedMinutes)}
                  </p>

                  <div className="mt-4">
                    <span className="font-heading text-3xl font-bold tabular-nums">
                      {formatPaise(config.basePricePaise)}
                    </span>
                    <span className="text-sm text-muted-foreground"> base</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    + {formatPaise(config.perKmPaise)}/km · {formatPaise(config.weightSurchargePaise)}/500g surcharge
                  </p>

                  <ul className="mt-6 flex flex-1 flex-col gap-2">
                    {meta.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={0.3}>
          <div className="mx-auto mt-10 max-w-2xl text-center text-xs text-muted-foreground">
            <p>COD: 2% of collected amount (min ₹10 for instant/sameDay, min ₹20 for nextDay/onDemand)</p>
            <p className="mt-1">All prices exclude 18% GST. Volume discounts and custom rates available for enterprise merchants.</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
