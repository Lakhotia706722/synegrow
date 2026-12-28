"use client";

import Link from "next/link";
import { brand } from "@/config/brand";
import { Button } from "@/components/ui/button";
import { MagneticButton } from "@/components/motion/magnetic-button";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { AmbientBackdrop, HeroScene, StatusDot } from "@/components/visuals";
import { ArrowRight } from "lucide-react";

function scrollTo(hash: string) {
  document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
}

const STATS = [
  { value: 8, suffix: "", label: "Cities" },
  { value: 25, suffix: "", label: "Hubs" },
  { value: 120, suffix: "+", label: "Riders" },
  { value: 60, suffix: " min", label: "Delivery" },
] as const;

const STAT_TINTS = ["bg-surface-indigo", "bg-surface-violet", "bg-surface-electric", "bg-surface-lime"] as const;

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-24 pb-16 md:pt-32 md:pb-28">
      <AmbientBackdrop parallax />
      {/* Fade into the next section */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div>
            <Stagger className="flex flex-col gap-6">
              <StaggerItem>
                <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-lime px-3 py-1 shadow-[0_0_24px_-8px_var(--glow-accent)]">
                  <StatusDot pulse className="text-lime-ink" />
                  <span className="text-xs font-medium text-lime-ink">Now live in 8 cities</span>
                </div>
              </StaggerItem>

              <StaggerItem>
                <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
                  {brand.tagline.split("for")[0]}
                  <span className="text-primary">for</span>
                  {" "}
                  <span className="text-brand-gradient">D2C Brands</span>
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
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {STATS.map((stat, i) => (
                  <div
                    key={stat.label}
                    className={`rounded-2xl border border-border/60 px-2 py-3 text-center backdrop-blur-sm ${STAT_TINTS[i]}`}
                  >
                    <div className="font-heading text-lg font-bold whitespace-nowrap sm:text-3xl">
                      <CountUp to={stat.value} suffix={stat.suffix} />
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{stat.label}</div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>

          <HeroScene />
        </div>
      </div>
    </section>
  );
}
