"use client";

import Link from "next/link";
import { brand } from "@/config/brand";
import { Button } from "@/components/ui/button";
import { MagneticButton } from "@/components/motion/magnetic-button";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { useReducedMotion } from "@/lib/animations";
import { motion } from "motion/react";
import { ArrowRight, Package, Truck, MapPin } from "lucide-react";

function scrollTo(hash: string) {
  document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
}

function DeliveryVisualization() {
  const reduced = useReducedMotion();

  const nodes = [
    { icon: Package, label: "Merchant", x: 10, y: 50 },
    { icon: Truck, label: "Rider", x: 50, y: 50 },
    { icon: MapPin, label: "Customer", x: 90, y: 50 },
  ];

  return (
    <div className="relative aspect-[4/3] w-full max-w-lg mx-auto lg:mx-0" aria-hidden="true">
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-primary/10 via-transparent to-accent/10 border border-border/50" />

      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" fill="none">
        <path
          d="M15 50 Q32.5 35 50 50 Q67.5 65 85 50"
          stroke="currentColor"
          strokeWidth="0.3"
          strokeDasharray="2 2"
          className="text-muted-foreground/30"
        />
        {!reduced && (
          <motion.circle
            cx="15"
            cy="50"
            r="1.5"
            className="fill-accent"
            animate={{ cx: [15, 50, 85], cy: [50, 42, 50] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", repeatDelay: 1 }}
          />
        )}
      </svg>

      {nodes.map((node, i) => (
        <div
          key={node.label}
          className="absolute flex flex-col items-center gap-2"
          style={{ left: `${node.x}%`, top: `${node.y}%`, transform: "translate(-50%, -50%)" }}
        >
          {!reduced ? (
            <motion.div
              className="flex size-12 items-center justify-center rounded-xl bg-card border border-border shadow-lg"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.2 + 0.5, duration: 0.5, ease: "backOut" }}
            >
              <node.icon className="size-5 text-primary" />
            </motion.div>
          ) : (
            <div className="flex size-12 items-center justify-center rounded-xl bg-card border border-border shadow-lg">
              <node.icon className="size-5 text-primary" />
            </div>
          )}
          <span className="text-[10px] font-medium text-muted-foreground">{node.label}</span>
        </div>
      ))}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
        <div className="flex items-center gap-2 rounded-full bg-card/80 backdrop-blur border border-border px-3 py-1.5">
          <div className="size-2 rounded-full bg-accent animate-pulse" />
          <span className="text-xs font-medium text-muted-foreground">Live tracking active</span>
        </div>
      </div>
    </div>
  );
}

const STATS = [
  { value: 8, suffix: "", label: "Cities" },
  { value: 25, suffix: "", label: "Hubs" },
  { value: 120, suffix: "+", label: "Riders" },
  { value: 60, suffix: " min", label: "Delivery" },
] as const;

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-24 pb-16 md:pt-32 md:pb-24">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.15),transparent_60%)]" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div>
            <Stagger className="flex flex-col gap-6">
              <StaggerItem>
                <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1">
                  <div className="size-1.5 rounded-full bg-accent" />
                  <span className="text-xs font-medium text-accent">Now live in 8 cities</span>
                </div>
              </StaggerItem>

              <StaggerItem>
                <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
                  {brand.tagline.split("for")[0]}
                  <span className="text-primary">for</span>
                  {" "}
                  <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                    D2C Brands
                  </span>
                </h1>
              </StaggerItem>

              <StaggerItem>
                <p className="max-w-lg text-base text-muted-foreground leading-relaxed sm:text-lg">
                  {brand.description}
                </p>
              </StaggerItem>

              <StaggerItem>
                <div className="flex flex-wrap items-center gap-3">
                  <MagneticButton>
                    <Link href="/signup">
                      <Button size="lg">
                        Get Started
                        <ArrowRight className="ml-1 size-4" data-icon="inline-end" />
                      </Button>
                    </Link>
                  </MagneticButton>
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => scrollTo("#how-it-works")}
                  >
                    See How It Works
                  </Button>
                </div>
              </StaggerItem>
            </Stagger>

            <Reveal delay={0.6} className="mt-10">
              <div className="grid grid-cols-4 gap-4 border-t border-border/50 pt-6">
                {STATS.map((stat) => (
                  <div key={stat.label} className="text-center">
                    <div className="font-heading text-2xl font-bold sm:text-3xl">
                      <CountUp to={stat.value} suffix={stat.suffix} />
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{stat.label}</div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>

          <Reveal direction="right" delay={0.3}>
            <DeliveryVisualization />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
