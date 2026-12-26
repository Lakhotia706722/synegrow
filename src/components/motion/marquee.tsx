"use client";

import { type ReactNode } from "react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

interface MarqueeProps {
  speed?: number;
  pauseOnHover?: boolean;
  direction?: "left" | "right";
  className?: string;
  children: ReactNode;
}

export function Marquee({
  speed = 40,
  pauseOnHover = true,
  direction = "left",
  className,
  children,
}: MarqueeProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div className={cn("flex gap-8 overflow-hidden", className)}>
        {children}
      </div>
    );
  }

  const animationDirection = direction === "left" ? "normal" : "reverse";

  return (
    <div
      className={cn(
        "group flex overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]",
        className,
      )}
    >
      {[0, 1].map((i) => (
        <div
          key={i}
          aria-hidden={i === 1}
          className={cn(
            "flex shrink-0 gap-8 animate-marquee",
            pauseOnHover && "group-hover:[animation-play-state:paused]",
          )}
          style={{
            animationDuration: `${(1000 / speed) * 20}s`,
            animationDirection,
          }}
        >
          {children}
        </div>
      ))}
    </div>
  );
}
