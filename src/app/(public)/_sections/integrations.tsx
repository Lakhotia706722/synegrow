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
    <section id="integrations" className="py-24 md:py-32 bg-card/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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

        <div className="mx-auto mt-12 grid max-w-6xl gap-12 lg:grid-cols-2">
          <Stagger className="grid gap-4 sm:grid-cols-2">
            {INTEGRATIONS.map((item) => (
              <StaggerItem key={item.name}>
                <div className="rounded-xl border border-border bg-background p-5 transition-colors hover:border-primary/30">
                  <item.icon className="mb-3 size-6 text-primary" />
                  <h3 className="font-heading font-semibold">{item.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>

          <Reveal delay={0.2}>
            <div className="rounded-2xl border border-border bg-[#0d1117] p-5">
              <div className="mb-3 flex items-center gap-2">
                <div className="size-3 rounded-full bg-red-500/70" />
                <div className="size-3 rounded-full bg-yellow-500/70" />
                <div className="size-3 rounded-full bg-green-500/70" />
                <span className="ml-2 text-xs text-muted-foreground">api-example.ts</span>
              </div>
              <pre className="overflow-x-auto text-xs leading-relaxed text-[#c9d1d9]">
                <code>{CODE_SAMPLE}</code>
              </pre>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
