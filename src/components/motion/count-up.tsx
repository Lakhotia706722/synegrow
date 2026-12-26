"use client";

import { useEffect, useRef, useState } from "react";
import { useInView } from "motion/react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

interface CountUpProps {
  to: number;
  from?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  /** Overrides prefix/suffix/decimals, e.g. for locale-aware currency. */
  format?: (value: number) => string;
  className?: string;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export function CountUp({
  to,
  from = 0,
  duration = 1.5,
  prefix = "",
  suffix = "",
  decimals = 0,
  format,
  className,
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-48px" });
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? to : from);
  const displayRef = useRef(display);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (!inView) return;

    if (reduced) {
      displayRef.current = to;
      setDisplay(to);
      return;
    }

    // First reveal counts up from `from`; later value changes animate from the current number.
    const start = hasAnimated.current ? displayRef.current : from;
    hasAnimated.current = true;
    if (start === to) return;

    const startTime = performance.now();
    const durationMs = duration * 1000;
    let frame = 0;

    function tick(now: number) {
      const progress = Math.min((now - startTime) / durationMs, 1);
      const value = start + (to - start) * easeOutQuart(progress);
      displayRef.current = value;
      setDisplay(value);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, from, to, duration, reduced]);

  const render = (value: number) => (format ? format(value) : `${prefix}${value.toFixed(decimals)}${suffix}`);

  return (
    <span ref={ref} className={cn("tabular-nums", className)} aria-label={render(to)}>
      {render(display)}
    </span>
  );
}
