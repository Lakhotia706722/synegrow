"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "./use-reduced-motion";

let registered = false;

function ensurePlugins() {
  if (!registered) {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
}

export function useGsap(
  callback: (ctx: gsap.Context) => void,
  deps: React.DependencyList = [],
  scope?: React.RefObject<HTMLElement | null>,
) {
  const reduced = useReducedMotion();
  const ctxRef = useRef<gsap.Context | null>(null);

  useEffect(() => {
    if (reduced) return;

    ensurePlugins();

    // gsap.context runs this synchronously, before `ctx` is assigned, so use
    // the context GSAP passes in rather than the outer variable.
    const ctx = gsap.context((self: gsap.Context) => {
      callback(self);
    }, scope?.current ?? undefined);

    ctxRef.current = ctx;
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, ...deps]);

  return ctxRef;
}
