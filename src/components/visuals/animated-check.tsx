"use client";

import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

/** Success mark: a ring and check that draw themselves, with one soft burst. */
export function AnimatedCheck({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  const t = (delay: number) => ({ duration: reduced ? 0 : 0.6, delay: reduced ? 0 : delay, ease: [0.25, 0.1, 0.25, 1] as const });
  return (
    <div aria-hidden="true" className={cn("relative mx-auto size-20", className)}>
      {!reduced && <span className="absolute inset-0 rounded-full bg-success/25 animate-burst" />}
      <svg viewBox="0 0 80 80" className="relative size-full text-success">
        <motion.circle cx="40" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="5" className="opacity-90"
          initial={{ pathLength: reduced ? 1 : 0 }} animate={{ pathLength: 1 }} transition={t(0)} />
        <circle cx="40" cy="40" r="30" className="fill-success/10" />
        <motion.path d="M26 41 L36 51 L55 31" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: reduced ? 1 : 0 }} animate={{ pathLength: 1 }} transition={t(0.45)} />
      </svg>
    </div>
  );
}
