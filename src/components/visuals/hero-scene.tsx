"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "motion/react";
import { Bike, CheckCircle2, MapPin, PackageCheck, Store, Truck } from "lucide-react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";
import { RoutePath } from "./route-path";
import { StatusDot } from "./status-dot";

const STAGES = [
  { label: "Confirmed", icon: PackageCheck },
  { label: "Picked up", icon: Store },
  { label: "Out for delivery", icon: Truck },
  { label: "Delivered", icon: CheckCircle2 },
] as const;

/**
 * Decorative hero composition: a city map card with a live route, an order
 * progress preview that steps through the delivery stages, and two floating
 * status chips. Illustrative only: no figures, nothing clickable.
 */
export function HeroScene() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { margin: "-20px" });
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (reduced || !inView) return;
    const id = window.setInterval(() => setStage((s) => (s + 1) % STAGES.length), 1800);
    return () => window.clearInterval(id);
  }, [reduced, inView]);

  const current = reduced ? STAGES.length - 1 : stage;
  const enter = (delay: number) => ({
    initial: reduced ? false : { opacity: 0, y: 24, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: { duration: 0.7, delay, ease: [0.25, 0.1, 0.25, 1] as const },
  });

  return (
    <div ref={ref} aria-hidden="true" className="relative mx-auto w-full max-w-xl pb-10 md:pb-16">
      {/* Map card */}
      <motion.div {...enter(0.2)} className="relative overflow-hidden rounded-3xl border border-border bg-card/80 shadow-2xl shadow-primary/10">
        <div className="absolute inset-0 bg-grid" />
        <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(60% 70% at 30% 20%, var(--glow-primary), transparent 70%), radial-gradient(50% 60% at 90% 90%, var(--glow-accent), transparent 70%)" }} />
        {/* Streets */}
        <svg viewBox="0 0 400 260" className="absolute inset-0 size-full text-border" fill="none">
          <path d="M0 70 H400 M0 150 H400 M0 220 H400 M70 0 V260 M180 0 V260 M290 0 V260" stroke="currentColor" strokeWidth="10" opacity="0.35" />
          <path d="M0 70 H400 M0 150 H400 M0 220 H400 M70 0 V260 M180 0 V260 M290 0 V260" stroke="currentColor" strokeWidth="1" strokeDasharray="6 8" opacity="0.6" />
          <rect x="196" y="160" width="78" height="44" rx="8" className="fill-muted" opacity="0.6" />
          <rect x="84" y="84" width="80" height="52" rx="8" className="fill-muted" opacity="0.6" />
          <rect x="306" y="84" width="74" height="52" rx="8" className="fill-muted" opacity="0.5" />
        </svg>
        <div className="relative aspect-[400/260]">
          <RoutePath variant="city" className="absolute inset-x-[4%] top-[18%] h-[64%] w-[92%]" />
          <span className="absolute left-[5%] top-[66%] inline-flex items-center gap-1 rounded-full border border-border bg-card/90 px-2 py-0.5 text-[10px] font-medium shadow-sm">
            <Store className="size-3 text-primary" /> Pickup
          </span>
          <span className="absolute right-[5%] top-[8%] inline-flex items-center gap-1 rounded-full border border-border bg-card/90 px-2 py-0.5 text-[10px] font-medium shadow-sm">
            <MapPin className="size-3 text-success" /> Drop-off
          </span>
        </div>
      </motion.div>

      {/* Order progress preview */}
      <motion.div
        {...enter(0.45)}
        className="relative -mt-10 ml-auto w-[88%] rounded-2xl border border-border bg-card/95 p-4 shadow-xl shadow-black/20 sm:w-[70%] md:absolute md:-bottom-2 md:-right-6 md:mt-0 md:w-[62%]"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <StatusDot pulse={!reduced} className="text-accent" /> Live order
          </span>
          <span className="rounded-full bg-surface-lime px-2 py-0.5 text-[10px] font-medium text-lime-ink">60-minute</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <motion.div
            className="h-full origin-left rounded-full bg-brand-gradient"
            animate={{ scaleX: (current + 1) / STAGES.length }}
            transition={{ duration: reduced ? 0 : 0.6, ease: [0.25, 0.1, 0.25, 1] }}
          />
        </div>
        <ol className="mt-3 space-y-1.5">
          {STAGES.map((s, i) => {
            const done = i <= current;
            return (
              <li key={s.label} className="flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-md transition-colors duration-300",
                    done ? (i === STAGES.length - 1 ? "bg-success text-success-foreground" : "bg-primary text-primary-foreground") : "bg-muted text-muted-foreground",
                  )}
                >
                  <s.icon className="size-3" />
                </span>
                <span className={cn("transition-colors duration-300", done ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
                {i === current && !reduced && <StatusDot pulse className="ml-auto text-primary" />}
              </li>
            );
          })}
        </ol>
      </motion.div>

      {/* Floating chips (tablet and up) */}
      <motion.div {...enter(0.7)} className="absolute -left-4 top-6 hidden md:block">
        <div className="animate-float inline-flex items-center gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 text-xs font-medium shadow-lg">
          <span className="flex size-6 items-center justify-center rounded-lg bg-surface-indigo text-primary"><Bike className="size-3.5" /></span>
          Rider assigned
        </div>
      </motion.div>
      <motion.div {...enter(0.85)} className="absolute -right-3 top-[38%] hidden md:block">
        <div className="animate-float inline-flex items-center gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 text-xs font-medium shadow-lg" style={{ animationDelay: "-3s" }}>
          <span className="flex size-6 items-center justify-center rounded-lg bg-surface-lime text-lime-ink"><Truck className="size-3.5" /></span>
          Out for delivery
        </div>
      </motion.div>
    </div>
  );
}
