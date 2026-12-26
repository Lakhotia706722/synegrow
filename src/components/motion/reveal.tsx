"use client";

import { type ReactNode } from "react";
import { motion, type Variants } from "motion/react";
import { useReducedMotion, REVEAL_DURATION } from "@/lib/animations";
import { cn } from "@/lib/utils";

type Direction = "up" | "down" | "left" | "right";

const offsets: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: 24 },
  down: { x: 0, y: -24 },
  left: { x: 24, y: 0 },
  right: { x: -24, y: 0 },
};

interface RevealProps {
  direction?: Direction;
  delay?: number;
  duration?: number;
  once?: boolean;
  className?: string;
  children: ReactNode;
  "data-testid"?: string;
}

export function Reveal({
  direction = "up",
  delay = 0,
  duration = REVEAL_DURATION,
  once = true,
  className,
  children,
  ...rest
}: RevealProps) {
  const reduced = useReducedMotion();
  const offset = offsets[direction];

  if (reduced) {
    return (
      <div className={className} {...rest}>
        {children}
      </div>
    );
  }

  const variants: Variants = {
    hidden: { opacity: 0, x: offset.x, y: offset.y },
    visible: { opacity: 1, x: 0, y: 0 },
  };

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once, margin: "-48px" }}
      variants={variants}
      transition={{ duration, delay, ease: [0.25, 0.1, 0.25, 1] }}
      className={cn(className)}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
