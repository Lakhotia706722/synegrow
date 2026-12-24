---
inclusion: fileMatch
fileMatchPattern:
  - "src/**/*.tsx"
  - "src/**/*.ts"
  - "src/**/*.css"
---

# Synegrow Instant — Design Steering

## Direction
Bold, modern, premium, technology-driven: the product should read as a serious, well-funded logistics SaaS. Deep indigo-night surfaces, generous spacing, precise typography, and one high-voltage speed accent used with restraint.

## Tokens (defined once in `src/config/brand.ts`, consumed as CSS variables in `src/app/globals.css`)
- Dark background `#0B0B23`; primary (placeholder) `#4F46E5`; speed accent `#C6F432`; success `#16A34A`; warning `#F59E0B`; danger `#DC2626`.
- The lime speed accent is used primarily on dark backgrounds — for emphasis, highlights and motion trails, never as a large fill on light surfaces.

## Typography
- Headings: Sora (`font-heading` / `--font-sora`). Body: Inter (`font-sans` / `--font-inter`). Both loaded via `next/font` with `display: swap`.
- Analytics and financial figures always use tabular numerals (`tabular-nums` utility or `[data-numeric]`).

## Shape and spacing
- 4px spacing grid; card radius `16px` (`rounded-card`); control radius `10px` (`rounded-control`, the shadcn `--radius` base).
- Premium hierarchy: clear section rhythm, consistent alignment, restrained borders (`--border`), layered dark surfaces (`--background` / `--card`) rather than heavy shadows.

## Themes
- Light and dark are both first-class, driven by the `.dark` class on `<html>`; all colors must come from the token variables — no raw hex values in components.

## Responsive rules
- Support 360px mobile through 1920px desktop with no horizontal overflow at any width.
- Mobile layouts must not depend on pinned or scroll-driven animations; they degrade to static, readable sections.

## Visual principles
- Do not hardcode brand decisions in components — read them from `src/config/brand.ts`.
- Status semantics map to tokens: success/warning/danger; delivery speed semantics map to the speed accent.
- Keep sample/simulated data visually distinguishable from real-data styling conventions (mock badges where user-facing).
