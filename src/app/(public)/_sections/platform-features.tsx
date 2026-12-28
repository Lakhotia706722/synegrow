"use client";

import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import {
  LayoutDashboard,
  MapPin,
  BarChart3,
  ShoppingCart,
  Calculator,
  Bell,
} from "lucide-react";

const FEATURES = [
  {
    icon: LayoutDashboard,
    title: "Merchant Dashboard",
    description:
      "Manage orders, bulk operations, and monitor your entire logistics pipeline from a single interface.",
  },
  {
    icon: MapPin,
    title: "Live Tracking",
    description:
      "Real-time rider and package tracking with status updates for both merchants and end customers.",
  },
  {
    icon: BarChart3,
    title: "Smart Analytics",
    description:
      "Delivery performance, revenue insights, on-time rates, and operational metrics at a glance.",
  },
  {
    icon: ShoppingCart,
    title: "Multi-Channel Orders",
    description:
      "Accept orders from Shopify, WooCommerce, REST API, or create them manually — all in one place.",
  },
  {
    icon: Calculator,
    title: "Automated Pricing",
    description:
      "Dynamic pricing with zone-based rates, weight surcharges, COD fees, and transparent GST calculation.",
  },
  {
    icon: Bell,
    title: "Notifications",
    description:
      "Real-time order updates for merchants and customers via in-app alerts and status notifications.",
  },
] as const;

/** Icon tile tint per feature: text colour, surface and its hover glow. */
const FEATURE_TONES = [
  "text-primary bg-surface-indigo",
  "text-success bg-surface-success",
  "text-violet bg-surface-violet",
  "text-electric bg-surface-electric",
  "text-warning-ink bg-surface-warning",
  "text-lime-ink bg-surface-lime",
] as const;

export function PlatformFeaturesSection() {
  return (
    <section id="features" className="relative overflow-hidden py-24 md:py-32">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-50 [mask-image:linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Everything You Need to Ship Faster
            </h2>
            <p className="mt-4 text-muted-foreground">
              A complete logistics platform built for D2C brands that value speed, visibility, and control.
            </p>
          </div>
        </Reveal>

        <Stagger className="mx-auto mt-16 grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <StaggerItem key={feature.title} className="h-full">
              <div className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card p-6 hover-lift transition-colors hover:border-primary/30">
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-16 -right-16 size-40 rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${FEATURE_TONES[i]}`}
                />
                <div
                  className={`relative mb-4 flex size-11 items-center justify-center rounded-xl border border-current/15 transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none ${FEATURE_TONES[i]}`}
                >
                  <feature.icon className="size-5" />
                </div>
                <h3 className="relative font-heading text-lg font-semibold">{feature.title}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
