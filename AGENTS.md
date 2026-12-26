<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Synegrow Instant — Agent Guidance

## Product
**Synegrow Instant** is a premium logistics SaaS for D2C brands. Release 1 is a frontend-only build with simulated data. Brand config is in `src/config/brand.ts`.

## Phase discipline
The project builds in 9 phases (0–8). Never skip ahead. Never silently change requirements. Check the current phase before writing code.

## Stack
Next.js (App Router) · React · TypeScript strict · Tailwind CSS v4 · shadcn/ui · GSAP + Lenis + Motion · ECharts · MapLibre GL · TanStack Query + Zustand · React Hook Form + Zod · MSW

## Architecture
- Routes: `src/app/` with route groups `(public)`, `(auth)`, `(merchant)`, `admin/`, `rider/`, `track/`
- Domain logic: `src/features/` (orders, tracking, analytics, billing, riders, admin, onboarding, inventory, notifications, integrations)
- Shared UI: `src/components/ui/` (shadcn), `src/components/motion/`, `src/components/shared/`, `src/components/layout/`
- API layer: `src/lib/api/` — all screens use this; never call MSW directly from components
- Mock data: `src/lib/mock/` — MSW handlers, seed data, IndexedDB
- Types: `src/lib/types/`

## Key rules
- Use `@/` import alias for everything under `src/`.
- Read colors from CSS variables or `brand.ts`, never hardcode hex values.
- Prefer server components. Use `"use client"` only when needed.
- No `any`, no `@ts-ignore` without a comment explaining why.
- Animate only `transform` and `opacity` where possible. Target 60 fps.
- Support `prefers-reduced-motion`. No scroll hijacking on mobile.
- Every interactive element must have a working action or not be rendered.
