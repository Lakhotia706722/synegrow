"use client";

import { useEffect, type RefObject } from "react";

/**
 * Pauses CSS loops inside `ref` while it is off screen: sets `data-paused`,
 * which globals.css maps to `animation-play-state: paused`.
 */
export function useOffscreenPause(ref: RefObject<HTMLElement | SVGElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => el.setAttribute("data-paused", entry?.isIntersecting ? "false" : "true"),
      { rootMargin: "120px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
}
