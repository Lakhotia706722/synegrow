"use client";

import { useRef, type ReactNode, useCallback } from "react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

interface TiltCardProps {
  maxTilt?: number;
  scale?: number;
  className?: string;
  children: ReactNode;
}

export function TiltCard({
  maxTilt = 8,
  scale = 1.02,
  className,
  children,
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (reduced || !ref.current || e.pointerType === "touch") return;
      const rect = ref.current.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      ref.current.style.transform = `perspective(600px) rotateY(${x * maxTilt}deg) rotateX(${-y * maxTilt}deg) scale3d(${scale},${scale},${scale})`;
    },
    [reduced, maxTilt, scale],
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
      className={cn("transition-transform duration-200 ease-out will-change-transform", className)}
    >
      {children}
    </div>
  );
}
