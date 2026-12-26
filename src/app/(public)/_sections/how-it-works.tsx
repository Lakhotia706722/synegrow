"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { Reveal } from "@/components/motion/reveal";
import { useGsap, useReducedMotion } from "@/lib/animations";
import { ShoppingCart, Route, UserCheck, PackageCheck, Radio, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    icon: ShoppingCart,
    title: "Create Order",
    description: "Merchant places an order via the dashboard or API with pickup and delivery details.",
  },
  {
    icon: Route,
    title: "Smart Routing",
    description: "System checks serviceability, calculates pricing, and selects the optimal delivery route.",
  },
  {
    icon: UserCheck,
    title: "Rider Assignment",
    description: "Nearest available rider is automatically assigned based on proximity and availability.",
  },
  {
    icon: PackageCheck,
    title: "Pickup",
    description: "Rider arrives at the merchant location and picks up the package with OTP verification.",
  },
  {
    icon: Radio,
    title: "Live Tracking",
    description: "Real-time location updates for both merchant and customer throughout the delivery.",
  },
  {
    icon: CheckCircle2,
    title: "Delivery",
    description: "Package delivered to the customer. Analytics and billing updated automatically.",
  },
] as const;

export function HowItWorksSection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useGsap(
    () => {
      if (!lineRef.current || !containerRef.current) return;

      gsap.fromTo(
        lineRef.current,
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: "none",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top 60%",
            end: "bottom 60%",
            scrub: 0.5,
          },
        },
      );
    },
    [],
    containerRef,
  );

  return (
    <section id="how-it-works" className="overflow-x-clip py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              From Click to Doorstep in 60 Minutes
            </h2>
            <p className="mt-4 text-muted-foreground">
              A streamlined delivery workflow from order creation to doorstep — fully automated, fully tracked.
            </p>
          </div>
        </Reveal>

        <div ref={containerRef} className="relative mt-16 mx-auto max-w-3xl">
          <div className="absolute left-8 top-0 bottom-0 hidden w-px bg-border md:block" aria-hidden="true">
            {!reduced && (
              <div
                ref={lineRef}
                className="h-full w-full origin-top bg-primary"
              />
            )}
          </div>

          <ol className="space-y-8 md:space-y-12">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <Reveal
                  direction={i % 2 === 0 ? "left" : "right"}
                  delay={reduced ? 0 : i * 0.08}
                >
                  <div className="flex gap-4 md:gap-6">
                    <div className="relative z-10 flex size-16 shrink-0 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
                      <step.icon className="size-6 text-primary" />
                      <span className="absolute -top-2 -left-2 flex size-6 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                        {i + 1}
                      </span>
                    </div>
                    <div className={cn("pt-2", i === STEPS.length - 1 && "pb-0")}>
                      <h3 className="font-heading text-lg font-semibold">{step.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
