---
inclusion: alwaysMatch
---

# Synegrow Instant — Design Steering

## Visual direction
Bold, modern, premium, and technology-driven. Dark navy story sections, white work areas, one electric accent per purpose. The product should feel like a serious, well-funded logistics SaaS.

## Design tokens (from PRD)
| Token | Value |
|-------|-------|
| Ink (dark background) | `#0B0B23` |
| Primary | `#4F46E5` (indigo — placeholder) |
| Speed accent | `#C6F432` (lime — use on dark backgrounds only) |
| Success | `#16A34A` |
| Warning | `#F59E0B` |
| Danger | `#DC2626` |

## Typography
- **Headings:** Sora (`--font-sora`, utility: `font-heading`)
- **Body:** Inter (`--font-inter`, utility: `font-sans`)
- **Tabular numbers:** Use `tabular-nums` for analytics, financial data, and tables.

## Spacing and shape
- 4px spacing grid
- Card radius: 16px (`--radius-2xl` / `rounded-2xl`)
- Control radius: 10px (`--radius` / `rounded-lg`)
- Consistent padding and margin using Tailwind spacing scale

## Themes
- Light and dark, class-driven (`.dark` on `<html>`)
- Both themes are first-class; design for dark first on marketing pages, light first in the app workspace.
- CSS variables defined in `src/app/globals.css`

## Responsive breakpoints
- 360px minimum (mobile)
- 768px tablet
- 1024px laptop
- 1920px max desktop
- No horizontal overflow at any breakpoint

## Accessibility
- WCAG 2.2 AA compliance
- Keyboard navigation with visible focus rings
- Reduced motion support via `prefers-reduced-motion`
- Semantic HTML and ARIA where needed
