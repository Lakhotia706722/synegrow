---
inclusion: alwaysMatch
---

# Synegrow Instant — Development Steering

## Build phases
| Phase | Deliverable | Done when |
|-------|-------------|-----------|
| 0 | Project setup and steering files | App runs; rules and stack are recorded |
| 1 | Design system and motion components | A showcase page displays them all |
| 2 | Data types, mock API, seed data, simulator | Tests pass for rates, serviceability and status changes |
| 3 | Public website with 13 sections | Scroll story works on desktop and phone |
| 4 | Auth, onboarding, app shell | Role switcher and navigation work |
| 5 | Orders, rates, booking, labels, exceptions | M-01 to M-10 work end to end |
| 6 | Analytics dashboard | All charts filter and drill down |
| 7 | Tracking, rider and admin views | Status syncs across tabs |
| 8 | P1 and P2 features, polish, testing | Acceptance test and quality targets pass |

## Testing standards
- **Unit tests:** Vitest + Testing Library for components and business logic.
- **E2E tests:** Playwright for critical user journeys.
- **Type checking:** `tsc --noEmit` must pass with zero errors.
- **Linting:** ESLint must pass.

## Code quality rules
1. Never build everything in one go — follow the phase plan.
2. No real backend dependencies in Release 1.
3. No hardcoded business logic in UI components.
4. Strict TypeScript — no `any`, no `@ts-ignore` without explanation.
5. No placeholder buttons that do nothing — every interactive element needs a working action or is not rendered.
6. Use reusable components; do not duplicate code.
7. Do not compromise performance for animation.
8. Sample data must be clearly distinguishable from real data.
9. Do not install unnecessary libraries.

## Quality targets
| Area | Target |
|------|--------|
| Lighthouse (mobile, public pages) | Performance 85+, Accessibility 95+, SEO 95+ |
| LCP | Under 2.5s |
| CLS | Under 0.1 |
| Smoothness | No visible stutter on mid-range Android |
| Screen sizes | 360px to 1920px, no horizontal overflow |
| Accessibility | WCAG 2.2 AA, keyboard navigation, visible focus, reduced motion |
| Browsers | Current Chrome, Edge, Safari, Firefox |
| Code | No TypeScript or lint errors; tests pass |
