import { Marquee } from "@/components/motion/marquee";
import { Reveal } from "@/components/motion/reveal";

const SEGMENTS = [
  "Fashion & Apparel",
  "Beauty & Wellness",
  "Electronics & Gadgets",
  "Food & Beverages",
  "Health & Nutrition",
  "Home & Living",
  "Baby & Kids",
  "Sports & Fitness",
] as const;

const CHIP_DOTS = ["bg-primary", "bg-violet", "bg-electric", "bg-accent", "bg-success", "bg-warning"] as const;

export function TrustedBySection() {
  return (
    <section className="relative border-y border-border/50 bg-gradient-to-r from-surface-indigo via-transparent to-surface-violet py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <p className="mb-6 text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Trusted by leading D2C brands across India
          </p>
        </Reveal>
      </div>
      <div className="relative [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
        <Marquee speed={30} pauseOnHover>
          {SEGMENTS.map((segment, i) => (
            <span
              key={segment}
              className="inline-flex items-center gap-2 rounded-full border border-border/50 bg-card/70 px-5 py-2 text-sm font-medium text-muted-foreground whitespace-nowrap"
            >
              <span aria-hidden="true" className={`size-1.5 rounded-full ${CHIP_DOTS[i % CHIP_DOTS.length]}`} />
              {segment}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}
