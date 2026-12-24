# Synegrow Instant

Premium logistics and instant-delivery management platform for D2C brands (Release 1: frontend + typed mock API).

## Commands

```bash
npm run dev        # start Next.js (Turbopack)
npm run build      # production build
npm run lint       # ESLint
npm run typecheck  # TypeScript project check
npm test           # Vitest (configured in a later phase)
```

## Layout

- `src/app/` route areas: `(public)`, `(auth)`, `(merchant)`, `admin/`, `rider/`, `track/`
- `src/components/` `ui/` (shadcn primitives), `motion/`, `shared/`, `layout/`
- `src/features/` domain modules (orders, tracking, analytics, billing, riders, admin, onboarding, inventory, notifications, integrations)
- `src/lib/` `api/`, `mock/`, `types/`, `utils/`, `validations/`
- `src/config/brand.ts` central brand + theme tokens
- `.kiro/steering/` product, tech, design, animation and development rules

See `.kiro/steering/development.md` for the nine-phase plan.
