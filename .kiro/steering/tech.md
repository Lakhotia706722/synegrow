---
inclusion: alwaysMatch
---

# Synegrow Instant — Technology & Architecture Steering

## Stack (do not substitute or add without explicit approval)
- Next.js App Router (v16) with React server components by default; TypeScript `strict` plus `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`.
- Tailwind CSS v4 with a token-driven theme; shadcn/ui components (Radix primitives + CVA) live in `src/components/ui/`.
- Animation: GSAP (+ ScrollTrigger) for scroll storytelling, Motion (framer-motion) for component interactions, Lenis for smooth scrolling, Lottie only where genuinely useful.
- Charts: Apache ECharts, dynamically imported. Maps: MapLibre GL with free OpenStreetMap tiles, dynamically imported.
- State/data: TanStack Query (server state), Zustand (client UI state), TanStack Table.
- Forms: React Hook Form + Zod (`src/lib/validations/` owns schemas).
- Mock backend: MSW, IndexedDB, BroadcastChannel, deterministic seeded data.
- Testing: Vitest + React Testing Library (unit/component), Playwright (e2e).

## Next.js v16 conventions that apply to every change
- `params`, `searchParams`, `cookies()`, `headers()` are async — await them; use the generated `PageProps<'/route'>` / `LayoutProps<'/route'>` helpers for typing.
- Turbopack is the default bundler; do not add webpack config. `proxy.ts` replaces `middleware.ts` when request interception is needed.
- `cacheComponents` is enabled: dynamic data access must sit inside Suspense boundaries.
- Consult `node_modules/next/dist/docs/` (version-matched, referenced from AGENTS.md) before using APIs that may have changed in this major version.

## Folder architecture (single source of truth)
- `src/app/(public)` marketing/tracking-public surfaces; `(auth)` sign in/up; `(merchant)` merchant app; `admin/`, `rider/`, `track/` dedicated route areas. Shared layouts go in `src/components/layout/`.
- `src/components/ui/` shadcn primitives only — no product logic. `src/components/motion/` reusable animated components (Reveal, CountUp, Marquee, TiltCard, MagneticButton, RoutePath, LiveMap wrapper, ChartCard, Skeleton, Toast, Drawer, CommandPalette). `src/components/shared/` cross-feature building blocks.
- `src/features/<domain>/` self-contained modules (`orders`, `tracking`, `analytics`, `billing`, `riders`, `admin`, `onboarding`, `inventory`, `notifications`, `integrations`). A feature may expose components, hooks, stores, and queries; features must not import each other's internals, only their public entry points.
- `src/lib/api/` typed client + query keys; `src/lib/mock/` MSW handlers, seed data, IndexedDB/BroadcastChannel sync; `src/lib/types/` domain types; `src/lib/validations/` Zod schemas; `src/lib/utils/` helpers (`cn` lives at `src/lib/utils.ts`).
- `src/stores/` Zustand stores; `src/hooks/` shared hooks; `src/config/` brand and app config; `src/styles/` supplementary styles; `src/tests/` test setup and utilities.

## Coding conventions
- Server components by default; add `"use client"` only for interactivity, animation, browser APIs, or query/store consumption.
- Never place business logic inside presentation components — lift it into feature modules, hooks, or the API layer.
- Every interactive element must perform a real action (navigate, mutate mock state, open a working drawer). No placeholder buttons.
- Path alias `@/*` → `src/*`. Named exports preferred. Keep components reusable; extract shared UI instead of duplicating markup.
- Lazy-load heavy modules (ECharts, MapLibre, Lottie) via `next/dynamic` so they stay out of the initial bundle.
