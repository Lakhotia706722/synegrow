---
inclusion: fileMatch
fileMatchPattern:
  - "src/**/*.tsx"
  - "src/**/*.ts"
---

# Synegrow Instant — Animation Steering

## Library responsibilities
- **GSAP (+ ScrollTrigger)**: scroll-driven storytelling (ScrollStory sections, route path draws, timeline choreography). Register plugins once in an isolated client module.
- **Motion (framer-motion)**: component-level interactions — reveals, hover/press feedback, drawers, toasts, page transitions.
- **Lenis**: smooth scrolling, wrapped in a single provider so it can be disabled per surface; never hijack scroll for effects.
- **Lottie**: only where genuinely useful (empty states, celebration moments); always lazy-loaded.

## Component inventory (build as reusable components in `src/components/motion/`)
Reveal, CountUp, Marquee, TiltCard, MagneticButton, ScrollStory, RoutePath, LiveMap, ChartCard, Skeleton, Toast, Drawer, CommandPalette, and page transitions. These are the only sanctioned animation entry points; features compose them rather than writing bespoke timelines.

## Timing and performance standards
- Micro-interactions: 150–250ms. Section reveals: 500–700ms.
- Animate `transform` and `opacity` only; avoid animating layout properties (width/top/left) or box-shadow-heavy paint work.
- Target 60fps; animation code stays isolated in motion components so the rest of the tree doesn't rerender. Keep animation code client-only and out of server components.
- Kill/cleanup all GSAP timelines and ScrollTrigger instances on unmount; avoid layout thrash and unnecessary re-renders.

## Accessibility
- Respect `prefers-reduced-motion` in every animated component (CSS fallback is global; JS-driven animation must check the media query and reduce to opacity-only or static states).
- Never make content or actions unreachable without animation; motion is enhancement, not a gate.
- No scroll hijacking; no pinned scroll sequences on mobile layouts.
