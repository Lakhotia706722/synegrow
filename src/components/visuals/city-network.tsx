"use client";

import { useMemo, useRef } from "react";
import { motion, useInView } from "motion/react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

export interface NetworkCity {
  name: string;
  lat: number;
  lng: number;
}

const W = 400;
const H = 300;
const PAD = 36;

/**
 * Decorative network sketch: each city is placed from its real latitude and
 * longitude, linked to its two nearest neighbours. Purely illustrative; the
 * links are not routes or lanes. Hidden from assistive technology.
 */
export function CityNetwork({ cities, className }: { cities: readonly NetworkCity[]; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduced = useReducedMotion();

  const { nodes, links } = useMemo(() => {
    const lats = cities.map((c) => c.lat);
    const lngs = cities.map((c) => c.lng);
    const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
    const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
    const sx = (lng: number) => PAD + ((lng - minLng) / (maxLng - minLng || 1)) * (W - PAD * 2);
    const sy = (lat: number) => PAD + ((maxLat - lat) / (maxLat - minLat || 1)) * (H - PAD * 2);
    const base = cities.map((c) => ({ name: c.name, x: sx(c.lng), y: sy(c.lat) }));
    // When two cities sit close together, the eastern one's label goes below its dot.
    const placed = base.map((n) => ({
      ...n,
      below: base.some((m) => m !== n && Math.hypot(m.x - n.x, m.y - n.y) < 40 && m.x < n.x),
    }));

    const seen = new Set<string>();
    const pairs: { a: (typeof placed)[number]; b: (typeof placed)[number] }[] = [];
    for (const a of placed) {
      const nearest = placed
        .filter((b) => b !== a)
        .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))
        .slice(0, 2);
      for (const b of nearest) {
        const key = [a.name, b.name].sort().join("|");
        if (!seen.has(key)) {
          seen.add(key);
          pairs.push({ a, b });
        }
      }
    }
    return { nodes: placed, links: pairs };
  }, [cities]);

  const show = reduced || inView;

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className={cn("h-auto w-full", className)}>
      <defs>
        <linearGradient id="city-link" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="var(--violet)" />
        </linearGradient>
      </defs>
      {links.map(({ a, b }, i) => (
        <g key={`${a.name}-${b.name}`}>
          <motion.line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="url(#city-link)"
            strokeWidth={1.5}
            strokeLinecap="round"
            initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 0.6 : 0 }}
            animate={show ? { pathLength: 1, opacity: 0.6 } : undefined}
            transition={{ duration: 0.8, delay: 0.1 + i * 0.06, ease: "easeOut" }}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            className="text-accent md:animate-route-dash"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeDasharray="2 10"
            strokeLinecap="round"
            opacity={show ? 0.7 : 0}
          />
        </g>
      ))}
      {nodes.map((n, i) => (
        <motion.g
          key={n.name}
          initial={{ opacity: reduced ? 1 : 0, scale: reduced ? 1 : 0.6 }}
          animate={show ? { opacity: 1, scale: 1 } : undefined}
          transition={{ duration: 0.4, delay: 0.3 + i * 0.05 }}
          style={{ transformOrigin: `${n.x}px ${n.y}px` }}
        >
          <circle cx={n.x} cy={n.y} r={11} fill="var(--glow-primary)" />
          <circle cx={n.x} cy={n.y} r={4.5} fill="var(--primary)" stroke="var(--card)" strokeWidth={2} />
          <text
            x={n.x}
            y={n.below ? n.y + 20 : n.y - 12}
            textAnchor="middle"
            className="fill-muted-foreground font-sans"
            fontSize={12}
            fontWeight={500}
          >
            {n.name}
          </text>
        </motion.g>
      ))}
    </svg>
  );
}
