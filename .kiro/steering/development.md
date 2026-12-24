---
inclusion: alwaysMatch
---

# Synegrow Instant — Development Steering

## Phase plan (strictly sequential; stop at the end of the current phase)
- **Phase 0 — Foundation**: Next.js + TS strict + Tailwind + shadcn/ui, dependencies, folder architecture, brand config, steering files, global theme CSS, minimal verification page.
- **Phase 1 — Public marketing site**: hero, services (instant/same-day/next-day/on-demand courier), animated sections, Reveal/CountUp/Marquee/TiltCard/MagneticButton, ScrollStory, CTA and footer.
- **Phase 2 — Typed mock API layer**: domain types, Zod schemas, MSW handlers, deterministic seed, IndexedDB persistence, BroadcastChannel sync, TanStack Query wiring.
- **Phase 3 — Auth + onboarding**: (auth) routes, merchant onboarding wizard (RHF + Zod), shell/navigation for the merchant app.
- **Phase 4 — Orders core**: order creation flow, service selection, orders table (TanStack Table), filters, detail drawer.
- **Phase 5 — Riders + assignment**: rider list, assignment flow, rider app surfaces, notifications.
- **Phase 6 — Live tracking + maps**: MapLibre map components, RoutePath/LiveMap animations, `/track/[trackingCode]` customer page.
- **Phase 7 — Analytics + billing**: ECharts dashboards (lazy), ChartCard, tabular-numeral financials, billing views.
- **Phase 8 — Admin, integrations, inventory, polish**: admin surfaces, integrations and inventory modules, performance pass, e2e coverage.

## Quality bar for every phase
- `npm run build` and `tsc --noEmit` clean; ESLint clean for changed files.
- Components render correctly at 360px and 1920px with no horizontal overflow.
- No new dependency without justification; keep the dependency set aligned with the PRD stack.

## Testing standards
- Unit/component: Vitest + React Testing Library; co-locate tests or keep shared setup in `src/tests/`. Cover pure logic (seed generators, validation schemas, query-key factories, route helpers) and interactive components.
- E2E: Playwright; phase-appropriate journeys (later phases: create order → assign → track → delivered).
- Tests run against the MSW mock layer; no network dependency.

## Code quality rules
- TypeScript strict everywhere; prefer discriminated unions for order/service/rider states over stringly-typed fields.
- Single source of truth per concept: types in `src/lib/types/`, schemas in `src/lib/validations/`, query keys in `src/lib/api/`, tokens in `src/config/brand.ts`.
- Feature modules stay independent; shared code is promoted to `src/components/shared/` or `src/hooks/` deliberately, not preemptively.
- Keep simulated data clearly separated from real-data code paths; label mock data in UI where user-facing.
- Every interactive element ships with a working behavior in the phase that introduces it.
