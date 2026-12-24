---
inclusion: alwaysMatch
---

# Synegrow Instant — Product Steering

## Vision
Synegrow Instant is an end-to-end logistics and delivery management platform for D2C brands and online merchants. Its core promise is **60-minute delivery**, alongside same-day delivery, next-day delivery, and instant on-demand courier booking. Release 1 is a fully working frontend powered by a typed mock API layer — no real backend.

## Users and surfaces
Five distinct experiences share one design system:

1. **Merchant** — `/` app surfaces under the `(merchant)` route group: orders, analytics, billing, inventory, integrations, onboarding.
2. **Merchant operations staff** — same merchant app, operator-focused flows (order assignment, exceptions, rider coordination).
3. **Platform administrator** — `/admin` area: fleet, merchants, service configuration, platform analytics.
4. **Delivery rider** — `/rider` area: task list, pickup/dropoff actions, earnings. Mobile-first.
5. **End customer** — `/track/[trackingCode]` public tracking page plus the public marketing site in `(public)`.

## Core journey (must be demonstrable end to end)
Create order → select service → assign rider → pickup → live tracking → delivery → updated analytics.

## Services
- Instant (60-minute) delivery — the flagship promise; prioritize its UX everywhere.
- Same-day delivery.
- Next-day delivery.
- Instant on-demand courier booking.

## Scope boundaries for Release 1
- All data is simulated: MSW + IndexedDB persistence + BroadcastChannel cross-tab sync + deterministic seeded data. Mock data must be clearly distinguishable from real data (types and seed helpers live under `src/lib/mock/`).
- No real payments, SMS, emails, auth providers, or third-party logistics APIs.
- No real backend dependencies of any kind; the API layer in `src/lib/api/` must stay typed and swappable with a real client later.
- Brand identity is not final: indigo `#4F46E5` is the placeholder primary. Do not invent a final logo or elaborate brand lockups.

## Phase discipline
Work proceeds in nine phases (0–8). Never build everything at once, never skip ahead of the current phase, and never silently change product requirements — surface trade-off decisions instead.
