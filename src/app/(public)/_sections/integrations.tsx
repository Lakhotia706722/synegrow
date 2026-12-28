"use client";

import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { ShoppingBag, Globe, Code2, Webhook } from "lucide-react";

const INTEGRATIONS = [
  {
    icon: ShoppingBag,
    name: "Shopify",
    description: "One-click install from the Shopify App Store. Auto-sync orders, inventory, and tracking updates.",
  },
  {
    icon: Globe,
    name: "WooCommerce",
    description: "WordPress plugin with automatic order import, real-time status sync, and bulk shipping.",
  },
  {
    icon: Code2,
    name: "REST API",
    description: "Full API access for custom integrations. Create orders, check serviceability, and track shipments programmatically.",
  },
  {
    icon: Webhook,
    name: "Webhooks",
    description: "Real-time event notifications for order status changes, delivery updates, and rider assignments.",
  },
] as const;

const INTEGRATION_TONES = [
  "text-success bg-surface-success",
  "text-violet bg-surface-violet",
  "text-primary bg-surface-indigo",
  "text-electric bg-surface-electric",
] as const;

const CODE_SAMPLE = `const order = await api.orders.create({
  merchantId: "MER-001",
  serviceType: "instant",
  pickupAddress: {
    line1: "Shop 12, Andheri Market",
    city: "Mumbai",
    pinCode: "400069"
  },
  deliveryAddress: {
    line1: "Flat 403, Sunrise Towers",
    city: "Mumbai",
    pinCode: "400058"
  },
  items: [{ name: "Package", quantity: 1 }]
});`;

export function IntegrationsSection() {
  return (
    <section id="integrations" className="relative overflow-hidden py-24 md:py-32 bg-card/50">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Connect Your Store in Minutes
            </h2>
            <p className="mt-4 text-muted-foreground">
              Integrate with your existing e-commerce platform or build custom workflows with our API.
            </p>
          </div>
        </Reveal>

        <div className="relative mx-auto mt-12 grid max-w-6xl gap-12 lg:grid-cols-2">
          {/* Connector lines from the platform cards to the API sample (desktop only). */}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute top-0 left-1/2 hidden h-full w-12 -translate-x-1/2 text-primary lg:block"
          >
            {[22, 50, 78].map((y) => (
              <path
                key={y}
                d={`M0 ${y} C 50 ${y}, 50 50, 100 50`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="3 5"
                vectorEffect="non-scaling-stroke"
                className="opacity-50 animate-route-dash"
              />
            ))}
          </svg>
          <Stagger className="grid gap-4 sm:grid-cols-2">
            {INTEGRATIONS.map((item, i) => (
              <StaggerItem key={item.name} className="h-full">
                <div className="group h-full rounded-xl border border-border bg-background p-5 hover-lift transition-colors hover:border-primary/30">
                  <span className={`mb-3 flex size-10 items-center justify-center rounded-xl border border-current/15 transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none ${INTEGRATION_TONES[i]}`}>
                    <item.icon className="size-5" />
                  </span>
                  <h3 className="font-heading font-semibold">{item.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>

          <Reveal delay={0.2}>
            <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-code p-5 shadow-[0_24px_60px_-28px_var(--glow-primary)]">
              <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-20 size-56 rounded-full bg-[radial-gradient(circle,var(--glow-violet),transparent_70%)]" />
              <div className="relative mb-3 flex items-center gap-2" aria-hidden="true">
                <div className="size-3 rounded-full bg-danger/70" />
                <div className="size-3 rounded-full bg-warning/70" />
                <div className="size-3 rounded-full bg-success/70" />
                <span className="ml-2 text-xs text-code-foreground/60">api-example.ts</span>
              </div>
              <div aria-hidden="true" className="absolute inset-x-0 top-12 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
              <pre className="relative overflow-x-auto pt-2 text-xs leading-relaxed text-code-foreground">
                <code>{CODE_SAMPLE}</code>
              </pre>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
