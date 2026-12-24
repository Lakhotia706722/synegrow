import { brand } from "@/config/brand";
import { Button } from "@/components/ui/button";

const tokenSwatches = [
  { label: "Primary", token: "bg-primary", hex: brand.colors.primary },
  { label: "Speed accent", token: "bg-accent", hex: brand.colors.accent },
  { label: "Success", token: "bg-success", hex: brand.colors.success },
  { label: "Warning", token: "bg-warning", hex: brand.colors.warning },
  { label: "Danger", token: "bg-destructive", hex: brand.colors.danger },
] as const;

const setupChecks = [
  "Next.js App Router with TypeScript strict mode",
  "Tailwind CSS theme variables wired to the brand tokens",
  "shadcn/ui component base (Radix + CVA) configured",
  "Animation, data, form and mock-API dependencies installed",
  "Feature folder architecture established",
] as const;

export default function PhaseZeroPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-16">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="rounded-control border border-border bg-card px-3 py-1 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Phase 0 · Foundation
        </span>
        <h1 className="font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
          {brand.name}
        </h1>
        <p className="max-w-md text-balance text-sm text-muted-foreground sm:text-base">
          {brand.tagline}. Setup verification page; the marketing site and app
          surfaces arrive in later phases.
        </p>
        <Button asChild variant="accent" size="lg">
          <a href="#setup-checklist">View setup checklist</a>
        </Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tokenSwatches.map((swatch) => (
          <div
            key={swatch.label}
            className="flex flex-col items-center gap-2 rounded-card border border-border bg-card p-4"
          >
            <span
              aria-hidden="true"
              className={`size-10 rounded-control ${swatch.token}`}
            />
            <span className="text-xs font-medium">{swatch.label}</span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {swatch.hex}
            </span>
          </div>
        ))}
      </section>

      <section
        id="setup-checklist"
        className="w-full max-w-xl rounded-card border border-border bg-card p-6"
      >
        <h2 className="font-heading text-lg font-semibold">Setup checklist</h2>
        <ul className="mt-4 flex flex-col gap-2 text-sm text-muted-foreground">
          {setupChecks.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-success"
              />
              {item}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
