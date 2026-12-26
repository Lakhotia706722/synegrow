"use client";

import { Reveal } from "@/components/motion/reveal";
import { CountUp } from "@/components/motion/count-up";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { CITIES, HUBS, ZONES } from "@/lib/mock/seed/geography";
import { MapPin } from "lucide-react";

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
    <section id="coverage" className="py-24 md:py-32 bg-card/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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

        <Reveal delay={0.15}>
          <div className="mx-auto mt-10 flex flex-wrap items-center justify-center gap-8 text-center">
            <div>
              <div className="font-heading text-3xl font-bold tabular-nums">
                <CountUp to={CITIES.length} />
              </div>
              <p className="text-sm text-muted-foreground">Cities</p>
            </div>
            <div className="h-8 w-px bg-border" />
            <div>
              <div className="font-heading text-3xl font-bold tabular-nums">
                <CountUp to={HUBS.length} />
              </div>
              <p className="text-sm text-muted-foreground">Hubs</p>
            </div>
            <div className="h-8 w-px bg-border" />
            <div>
              <div className="font-heading text-3xl font-bold tabular-nums">
                <CountUp to={totalPincodes} suffix="+" />
              </div>
              <p className="text-sm text-muted-foreground">Pincodes</p>
            </div>
          </div>
        </Reveal>

        <Stagger className="mx-auto mt-12 grid max-w-4xl gap-4 grid-cols-2 lg:grid-cols-4">
          {CITIES.map((city) => {
            const stats = getCityStats(city.name);
            return (
              <StaggerItem key={city.name}>
                <div className="rounded-xl border border-border bg-card p-4 text-center">
                  <MapPin className="mx-auto mb-2 size-5 text-primary" />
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
