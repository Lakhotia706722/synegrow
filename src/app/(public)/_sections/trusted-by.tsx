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

export function TrustedBySection() {
  return (
    <section className="border-y border-border/50 py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <p className="mb-6 text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Trusted by leading D2C brands across India
          </p>
        </Reveal>
      </div>
      <Marquee speed={30} pauseOnHover>
        {SEGMENTS.map((segment) => (
          <span
            key={segment}
            className="inline-flex items-center rounded-full border border-border/50 bg-card/50 px-5 py-2 text-sm font-medium text-muted-foreground whitespace-nowrap"
          >
            {segment}
          </span>
        ))}
      </Marquee>
    </section>
  );
}
