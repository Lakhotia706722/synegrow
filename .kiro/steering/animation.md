---
inclusion: alwaysMatch
---

# Synegrow Instant — Animation Steering

## Libraries
- **GSAP + ScrollTrigger:** Complex scroll-driven storytelling, pinned sequences, parallax on the public site.
- **Lenis:** Smooth scrolling (wraps the page; integrates with GSAP ScrollTrigger).
- **Motion (Framer Motion):** Component-level interactions, enter/exit animations, layout animations in the app.
- **Lottie:** Only where a hand-crafted illustration animation genuinely improves the experience; do not use as a default.

## Timing
- Micro-interactions (hover, press, toggle): **150–250 ms**
- Section reveals (scroll-triggered): **500–700 ms** with ease-out
- Page transitions: smooth, never blocking navigation

## Performance rules
- Animate only `transform` and `opacity` where possible — avoid layout-triggering properties.
- Target **60 fps**; test on a mid-range Android device.
- Avoid unnecessary rerenders from animation state.
- Keep animation code isolated in `src/components/motion/` or co-located in feature modules — never inline complex GSAP timelines in page components.
- Lazy-load GSAP, Lenis, and Lottie on the client side.

## Reduced motion
- When `prefers-reduced-motion: reduce` is active: disable pinning, parallax, continuous loops.
- Content must show immediately — never depend on animation to reveal information.
- Fade-in with a short duration is acceptable; scroll-linked transforms are not.

## Mobile behaviour
- On screens under 768px, pinned scroll sequences become simple stacked reveals.
- Avoid scroll hijacking on mobile.
- Touch interactions should feel instant — no animation delay before a tap registers.

## Shared animated components (to be built in Phase 1)
`Reveal`, `CountUp`, `Marquee`, `TiltCard`, `MagneticButton`, `ScrollStory`, `RoutePath`, `LiveMap`, `ChartCard`, `Skeleton`, `Toast`, `Drawer`, `CommandPalette`, page transitions.

## App screens
- Motion shows change, loading, or status — it never delays a click.
- Keep the app workspace calm; reserve expressive animation for the marketing site.
