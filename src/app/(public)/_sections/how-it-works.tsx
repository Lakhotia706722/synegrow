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

/** One tint per step so the journey reads as a progression of colour. */
const STEP_TONES = [
  "text-primary bg-surface-indigo border-primary/30",
  "text-violet bg-surface-violet border-violet/30",
  "text-electric bg-surface-electric border-electric/30",
  "text-warning bg-surface-warning border-warning/30",
  "text-lime-ink bg-surface-lime border-accent/40",
  "text-success bg-surface-success border-success/30",
] as const;

export function HowItWorksSection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const parcelRef = useRef<HTMLDivElement>(null);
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

      if (parcelRef.current && trackRef.current) {
        const track = trackRef.current;
        gsap.fromTo(
          parcelRef.current,
          { y: 0 },
          {
            y: () => track.offsetHeight,
            ease: "none",
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top 60%",
              end: "bottom 60%",
              scrub: 0.5,
              invalidateOnRefresh: true,
            },
          },
        );
      }
    },
    [],
    containerRef,
  );

  return (
    <section id="how-it-works" className="relative overflow-x-clip py-24 md:py-32">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
          <div ref={trackRef} className="absolute left-8 top-0 bottom-0 hidden w-0.5 -translate-x-1/2 rounded-full bg-border md:block" aria-hidden="true">
            <div
              ref={lineRef}
              className="h-full w-full origin-top rounded-full bg-gradient-to-b from-primary via-violet to-success"
            />
            {!reduced && (
              <div ref={parcelRef} className="absolute -top-2 left-1/2 -ml-2 size-4 rounded-full bg-accent shadow-[0_0_16px_var(--glow-accent)] ring-4 ring-accent/20" />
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
                    <div className="relative z-10 flex size-16 shrink-0 items-center justify-center rounded-2xl bg-card shadow-sm">
                      <div aria-hidden="true" className={cn("absolute inset-0 rounded-2xl border", STEP_TONES[i])} />
                      <step.icon className={cn("relative size-6", STEP_TONES[i])} />
                      <span className="absolute -top-2 -left-2 flex size-6 items-center justify-center rounded-full bg-brand-gradient text-[10px] font-bold text-primary-foreground shadow-sm">
                        {i + 1}
                      </span>
                    </div>
                    <div className={cn("flex-1 rounded-2xl border border-border/60 bg-card/70 p-4 backdrop-blur-sm transition-colors duration-200 hover:border-primary/30", i === STEPS.length - 1 && "pb-4")}>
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
