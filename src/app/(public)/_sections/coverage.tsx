"use client";

import { Reveal } from "@/components/motion/reveal";
import { CountUp } from "@/components/motion/count-up";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { CITIES, HUBS, ZONES } from "@/lib/mock/seed/geography";
import { MapPin } from "lucide-react";
import { AmbientBackdrop, CityNetwork } from "@/components/visuals";

const CITY_TINTS = [
  "from-surface-indigo",
  "from-surface-violet",
  "from-surface-electric",
  "from-surface-lime",
  "from-surface-success",
  "from-surface-warning",
  "from-surface-violet",
  "from-surface-indigo",
] as const;

function getCityStats(city: string) {
  const hubs = HUBS.filter((h) => h.city === city);
  const pincodes = ZONES.filter((z) => hubs.some((h) => h.id === z.hubId)).flatMap(
    (z) => z.pincodes,
  );
  return { hubCount: hubs.length, pincodeCount: new Set(pincodes).size };
}

const totalPincodes = new Set(ZONES.flatMap((z) => z.pincodes)).size;

export function CoverageSection() {
  return (
    <section id="coverage" className="relative overflow-hidden py-24 md:py-32 bg-card/50">
      <AmbientBackdrop tone="soft" grid={false} />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Live Across {CITIES.length} Major Indian Cities
            </h2>
            <p className="mt-4 text-muted-foreground">
              Growing hub network for hyperlocal and intra-city deliveries.
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <figure className="relative mx-auto mt-10 max-w-xl overflow-hidden rounded-2xl border border-border bg-card/70 px-4 pt-4 pb-2 backdrop-blur-sm">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-60" />
            <CityNetwork cities={CITIES} className="relative" />
            <figcaption className="relative pb-1 text-center text-[10px] text-muted-foreground/70">
              Illustrative network view. Cities placed by location; links are not delivery lanes.
            </figcaption>
          </figure>
        </Reveal>

        <Reveal delay={0.15}>
          <div className="mx-auto mt-10 flex flex-wrap items-center justify-center gap-8 text-center">
            <div>
              <div className="font-heading text-3xl font-bold tabular-nums text-brand-gradient">
                <CountUp to={CITIES.length} />
              </div>
              <p className="text-sm text-muted-foreground">Cities</p>
            </div>
            <div className="h-8 w-px bg-border" />
            <div>
              <div className="font-heading text-3xl font-bold tabular-nums text-brand-gradient">
                <CountUp to={HUBS.length} />
              </div>
              <p className="text-sm text-muted-foreground">Hubs</p>
            </div>
            <div className="h-8 w-px bg-border" />
            <div>
              <div className="font-heading text-3xl font-bold tabular-nums text-brand-gradient">
                <CountUp to={totalPincodes} suffix="+" />
              </div>
              <p className="text-sm text-muted-foreground">Pincodes</p>
            </div>
          </div>
        </Reveal>

        <Stagger className="mx-auto mt-12 grid max-w-4xl gap-4 grid-cols-2 lg:grid-cols-4">
          {CITIES.map((city, i) => {
            const stats = getCityStats(city.name);
            return (
              <StaggerItem key={city.name} className="h-full">
                <div className={`h-full rounded-xl border border-border bg-gradient-to-b ${CITY_TINTS[i % CITY_TINTS.length]} to-card p-4 text-center hover-lift`}>
                  <span className="mx-auto mb-2 flex size-8 items-center justify-center rounded-full bg-card/80 text-primary shadow-sm">
                    <MapPin className="size-4" />
                  </span>
                  <h3 className="font-heading font-semibold">{city.name}</h3>
                  <p className="text-xs text-muted-foreground">{city.state}</p>
                  <div className="mt-3 flex justify-center gap-4 text-xs">
                    <span className="tabular-nums">
                      <span className="font-semibold text-foreground">{stats.hubCount}</span>{" "}
                      <span className="text-muted-foreground">hubs</span>
                    </span>
                    <span className="tabular-nums">
                      <span className="font-semibold text-foreground">{stats.pincodeCount}</span>{" "}
                      <span className="text-muted-foreground">pins</span>
                    </span>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
