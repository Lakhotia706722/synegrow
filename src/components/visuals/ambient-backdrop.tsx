"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGsap } from "@/lib/animations";
import { cn } from "@/lib/utils";
import { useOffscreenPause } from "./use-offscreen-pause";

/**
 * Decorative section background: brand glows over a faint map grid. The glows
 * drift slowly from 768px up, pause off screen, and stay still with reduced
 * motion. With `parallax`, the layers move at different speeds while scrolling
 * (desktop only).
 */
export function AmbientBackdrop({
  className,
  grid = true,
  parallax = false,
  tone = "brand",
}: {
  className?: string;
  grid?: boolean;
  parallax?: boolean;
  tone?: "brand" | "soft";
}) {
  const ref = useRef<HTMLDivElement>(null);
  useOffscreenPause(ref);

  useGsap(
    () => {
      if (!parallax || !ref.current || !window.matchMedia("(min-width: 1024px)").matches) return;
      ref.current.querySelectorAll<HTMLElement>("[data-depth]").forEach((layer) => {
        const depth = Number(layer.dataset.depth ?? "0");
        gsap.to(layer, {
          yPercent: depth * 18,
          ease: "none",
          scrollTrigger: { trigger: ref.current, start: "top top", end: "bottom top", scrub: 0.6 },
        });
      });
    },
    [parallax],
    ref,
  );

  const soft = tone === "soft";
  return (
    <div ref={ref} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {grid && (
        <div
          className="absolute inset-0 bg-grid"
          style={{ maskImage: "radial-gradient(ellipse at 50% 30%, black 20%, transparent 75%)", WebkitMaskImage: "radial-gradient(ellipse at 50% 30%, black 20%, transparent 75%)" }}
        />
      )}
      <div
        data-depth="1"
        className={cn("absolute -left-[10%] -top-[20%] h-[70%] w-[60%] rounded-full md:animate-drift", soft ? "opacity-60" : "opacity-100")}
        style={{ backgroundImage: "radial-gradient(closest-side, var(--glow-primary), transparent)" }}
      />
      <div
        data-depth="2"
        className={cn("absolute -right-[10%] top-[5%] h-[60%] w-[50%] rounded-full md:animate-drift", soft ? "opacity-50" : "opacity-100")}
        style={{ backgroundImage: "radial-gradient(closest-side, var(--glow-violet), transparent)", animationDelay: "-6s" }}
      />
      <div
        data-depth="3"
        className={cn("absolute bottom-[-25%] left-[30%] h-[55%] w-[45%] rounded-full md:animate-drift", soft ? "opacity-40" : "opacity-100")}
        style={{ backgroundImage: "radial-gradient(closest-side, var(--glow-accent), transparent)", animationDelay: "-11s" }}
      />
    </div>
  );
}
