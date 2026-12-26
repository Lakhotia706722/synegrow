---
inclusion: alwaysMatch
---

# Synegrow Instant — Technology Steering

## Stack
- **Framework:** Next.js (App Router), React, TypeScript strict
- **Styling:** Tailwind CSS v4, shadcn/ui (base-nova), Lucide icons
- **Animation:** GSAP + ScrollTrigger, Lenis smooth scroll, Motion (Framer Motion), Lottie (sparingly)
- **Charts:** Apache ECharts
- **Maps:** MapLibre GL with free OpenStreetMap-based tiles
- **State:** TanStack Query (server state), Zustand (client state), TanStack Table (data grids)
- **Forms:** React Hook Form + Zod
- **Mock backend:** MSW, IndexedDB, BroadcastChannel, deterministic seeded data
- **Testing:** Vitest, Testing Library, Playwright

## Folder structure
```
src/
  app/           — Next.js routes (route groups: (public), (auth), (merchant), admin, rider, track)
  components/    — ui/ (shadcn), motion/ (animated), shared/, layout/
  features/      — domain modules (orders, tracking, analytics, billing, riders, admin, onboarding, inventory, notifications, integrations)
  lib/           — api/, mock/, types/, utils/, validations/
  hooks/         — custom React hooks
  stores/        — Zustand stores
  config/        — brand.ts and other config
  styles/        — additional CSS
  tests/         — test setup and helpers
```

## Coding conventions
- Strict TypeScript: `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters` are on.
- Use `@/` path alias for all imports from `src/`.
- Prefer server components; use `"use client"` only when needed.
- Never hardcode business logic inside UI components — keep it in feature modules or lib/.
- Brand config lives in `src/config/brand.ts`. Read tokens from there or CSS variables, never hardcode hex values.
- Screens talk only to a typed API layer (`src/lib/api/`), so a real backend can replace MSW without rewriting UI.
- Do not install unnecessary libraries. Each new dependency needs a reason.

## External services
Release 1 has exactly one external dependency: **map tiles**. Everything else runs in the browser.
- **What:** raster street tiles behind maps, requested by the visitor's browser. Default provider is the OpenStreetMap Foundation's public server (`tile.openstreetmap.org`), set in `src/config/map.ts`.
- **Terms:** the [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) requires visible attribution ("© OpenStreetMap contributors", shown uncollapsed on every map) and allows only light use: no bulk downloading, no prefetching, no heavy traffic. It is fine for demos; production traffic needs its own or a commercial tile provider.
- **Changing provider:** set `NEXT_PUBLIC_MAP_TILE_URL` (an XYZ `{z}/{x}/{y}` template) and `NEXT_PUBLIC_MAP_ATTRIBUTION` at build time. Never put an API secret there: these values are inlined into the browser bundle.
- **Without it:** maps still draw markers and routes on a plain background with a notice; without WebGL, a route-progress diagram and a location list replace the map. No shipment information depends on tiles.

## Maps
- Use `LiveMap` from `@/components/maps`. It loads MapLibre and its CSS only when a map is about to scroll into view, so map code never reaches other pages.
- Markers and routes are GeoJSON layers updated with `setData`; never one DOM element per marker, never recreate the map for data changes.
- MapLibre's Web Worker is served from `public/vendor/`. After upgrading `maplibre-gl`, run `npm run sync:map-worker` (a test fails until you do).

## Tracking engines
- `src/features/tracking/` holds the pure ETA (`eta.ts`), delivery-promise/SLA (`sla.ts`) and timeline (`timeline.ts`) logic. Pass `now` in; never read the clock inside them.
- `sla.ts` is the only definition of delivery time and on-time: it measures to `deliveredAt`, never `updatedAt`. Phase 6 analytics delegates to it. Do not add another.
- ETA results are always marked `simulated: true`; screens must not present them as real-world predictions.
- What a customer may see on a timeline is decided in `buildTimeline` (`audience: "public"`), not by hiding things in components.

## Public tracking (mock security)
`/track` and `/track/[token]` need no sign-in. **These are frontend mock-security controls, not production security:** the mock API runs in the visitor's browser and every record is readable in IndexedDB. They model the rules a real tracking server must enforce, and a real backend must re-implement them server-side.
- **One whitelist.** Every public response is built by `toPublicTrackingView` / `toPublicShipmentSummary` (`src/features/tracking/public-view.ts`), field by field. Never fetch an order and hide fields in React; new `Order` fields stay private unless added there on purpose.
- **Never public:** customer phone and email, the street address (only area, city and a masked PIN, `4000XX`; map points rounded to ~1 km), payment and pricing, internal IDs (order, merchant, rider, event), rider surname, phone and location before out for delivery, failure reasons and internal event text, and the delivery code.
- **Access.** The URL carries a 128-bit random `trackingToken`; the AWB is never the URL key. AWB lookup needs the last four digits of the customer's mobile. Mobile lookup needs a 6-digit code. Malformed, unknown and mismatched lookups get the same answer.
- **Delivery code.** Only after the customer verifies their mobile for that shipment (`/api/track/:token/delivery-code`, session in the `X-Tracking-Session` header, 10-minute session). It is never in the tracking response, a URL, storage or logs.
- **Limits** (`src/lib/mock/rate-limit.ts`): AWB tries 5 per AWB and 20 per browser per 15 min; codes 3 per number and 10 per browser per 10 min; 5 wrong codes lock a code; 10 unknown tokens per 10 min; 5 new problem reports per hour.
- **Verification codes** (`src/lib/mock/customer-verification.ts`): no SMS is sent. In demo mode (`DEMO_MODE`: development, or a build with `NEXT_PUBLIC_DEMO_MODE=true`) the "sent" code appears in a labelled *Demo SMS* panel on the page. That panel never renders in a normal production build, and codes are never logged.
- **Demo customer:** `Ananya Desai`, `+91 95500 01234` (fictional) receives the demo rider's jobs 3, 4 and 6 each day (`SYNDEMO<yyyymmdd>3`, `…4`, `…6`), so mobile lookup lists several shipments. Existing browsers pick this up after a demo reset or on the next day.
- **Referrer.** `/track` pages send only the origin as `Referer` (`strict-origin`), so tokens never reach the tile server, and are marked `noindex`.
- **Problem reports** become `customer_report` notifications for the order's merchant and for admins (never riders or other merchants). Descriptions are plain text, rendered as text. A client request key plus a 30-minute same-category check stop duplicates.
