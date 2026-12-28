"use client";

import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { MagneticButton } from "@/components/motion/magnetic-button";
import { Button } from "@/components/ui/button";
import { ArrowRight, MessageSquare } from "lucide-react";
import { RoutePath } from "@/components/visuals";

function scrollTo(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

export function CtaSection() {
  return (
    <section id="cta" className="py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative mx-auto max-w-3xl overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-surface-indigo via-background to-surface-lime px-6 py-12 text-center shadow-[0_30px_80px_-40px_var(--glow-primary)] sm:p-16">
            <div className="pointer-events-none absolute inset-0 bg-mesh" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-50 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" aria-hidden="true" />
            <RoutePath
              variant="wave"
              highlight="both"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-40"
            />
            <h2 className="relative font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Ready to Deliver in 60 Minutes?
            </h2>
            <p className="relative mt-4 text-muted-foreground">
              Join hundreds of D2C brands shipping faster with Synegrow Instant.
              Get set up in under 10 minutes.
            </p>
            <div className="relative mt-8 flex flex-wrap items-center justify-center gap-4">
              <MagneticButton>
                <Link href="/signup">
                  <Button size="lg">
                    Start Shipping Today
                    <ArrowRight className="ml-1 size-4" data-icon="inline-end" />
                  </Button>
                </Link>
              </MagneticButton>
              <Button variant="outline" size="lg" onClick={() => scrollTo("#faq")}>
                <MessageSquare className="mr-1 size-4" data-icon="inline-start" />
                Talk to Sales
              </Button>
            </div>
            <p className="relative mt-6 text-xs text-muted-foreground/60">
              No credit card required · Free tier available · Setup in minutes
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
