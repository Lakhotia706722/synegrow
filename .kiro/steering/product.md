---
inclusion: alwaysMatch
---

# Synegrow Instant — Product Steering

## Vision
Synegrow Instant is an end-to-end logistics and delivery management platform for D2C brands and online merchants. Its core promise is **60-minute delivery**, alongside same-day delivery, next-day delivery, and instant on-demand courier booking. Release 1 is a fully working frontend powered by a typed mock API layer — no real backend.

## Users and surfaces
Five distinct experiences share one design system:

1. **Merchant** — app surfaces under the `(merchant)` route group: orders, analytics, billing, inventory, integrations, onboarding.
2. **Merchant operations staff** — same merchant app, operator-focused flows (bulk import, assignment, exceptions, rider coordination).
3. **Platform administrator** — `/admin` area: fleet control tower, merchants, service configuration, platform analytics.
4. **Delivery rider** — `/rider` area: task list, pickup/dropoff actions, earnings. Mobile-first.
5. **End customer** — `/track/[awb]` public tracking page plus the public marketing site in `(public)`.

## Core journey (must be demonstrable end to end)
Create order → select service → assign rider → pickup with OTP → live tracking → delivery → updated analytics.

## Services
- Instant (60-minute) delivery — the flagship promise; prioritize its UX everywhere.
- Same-day delivery — serviceable pincode, before 1 PM cut-off.
- Next-day delivery — broadest coverage.
- Instant on-demand courier booking — pickup and drop on map, vehicle selection, fare estimate.

## Scope boundaries for Release 1
- All data is simulated: MSW + IndexedDB persistence + BroadcastChannel cross-tab sync + deterministic seeded data (~5,000 orders, 8 cities, 25 hubs, 120 riders).
- No real payments, SMS, emails, auth providers, or third-party logistics APIs.
- No real backend dependencies of any kind; the API layer in `src/lib/api/` must stay typed and swappable.
- Brand identity is not final: indigo `#4F46E5` is the placeholder primary.
- Demo figures must be labelled as sample data. All people and phone numbers are fictional.

## Phase discipline
Work proceeds in nine phases (0–8). Never build everything at once, never skip ahead, and never silently change product requirements.
