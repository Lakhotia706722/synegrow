"use client";

import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { MagneticButton } from "@/components/motion/magnetic-button";
import { Button } from "@/components/ui/button";
import { ArrowRight, MessageSquare } from "lucide-react";

function scrollTo(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

export function CtaSection() {
  return (
    <section id="cta" className="py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative mx-auto max-w-3xl overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-background to-accent/5 p-10 text-center sm:p-16">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(79,70,229,0.15),transparent_60%)]"
              aria-hidden="true"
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
