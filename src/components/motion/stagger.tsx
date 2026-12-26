"use client";

import { type ReactNode } from "react";
import { motion, type Variants } from "motion/react";
import { useReducedMotion, STAGGER_OFFSET, REVEAL_DURATION } from "@/lib/animations";
import { cn } from "@/lib/utils";

interface StaggerProps {
  staggerDelay?: number;
  className?: string;
  children: ReactNode;
}

const container: Variants = {
  hidden: {},
  visible: (stagger: number) => ({
    transition: { staggerChildren: stagger },
  }),
};

const item: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: REVEAL_DURATION, ease: [0.25, 0.1, 0.25, 1] },
  },
};

export function Stagger({
  staggerDelay = STAGGER_OFFSET,
  className,
  children,
}: StaggerProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-48px" }}
      custom={staggerDelay}
      variants={container}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div variants={item} className={cn(className)}>
      {children}
    </motion.div>
  );
}
