"use client";

import { useRef, type ReactNode, useCallback } from "react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

interface MagneticButtonProps {
  strength?: number;
  className?: string;
  children: ReactNode;
}

export function MagneticButton({
  strength = 10,
  className,
  children,
}: MagneticButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (reduced || !ref.current || e.pointerType === "touch") return;
      const rect = ref.current.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      const dist = Math.sqrt(x * x + y * y);
      const maxDist = Math.max(rect.width, rect.height);
      const factor = Math.max(0, 1 - dist / maxDist);
      ref.current.style.transform = `translate(${x * factor * (strength / maxDist) * 2}px, ${y * factor * (strength / maxDist) * 2}px)`;
    },
    [reduced, strength],
  );

  const handleLeave = useCallback(() => {
    if (!ref.current) return;
    ref.current.style.transform = "";
  }, []);

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={cn("inline-block transition-transform duration-200 ease-out will-change-transform", className)}
    >
      {children}
    </div>
  );
}
