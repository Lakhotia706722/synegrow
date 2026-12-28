"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "motion/react";
import { Reveal } from "@/components/motion/reveal";
import { OrderStatusBadge } from "@/components/orders/order-badges";
import { AmbientBackdrop, RoutePath } from "@/components/visuals";
import { Button } from "@/components/ui/button";
import { runDemoJourney, type JourneyStep } from "@/lib/mock/demo-journey";
import { Play, Pause, RotateCcw } from "lucide-react";

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

function LiveDemoInner({ steps }: { steps: JourneyStep[] }) {
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const stop = useCallback(() => {
    setPlaying(false);
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  const play = useCallback(() => {
    setPlaying(true);
  }, []);

  const reset = useCallback(() => {
    stop();
    setCurrent(0);
  }, [stop]);

  useEffect(() => {
    if (!playing) return;
    intervalRef.current = setInterval(() => {
      setCurrent((prev) => {
        if (prev >= steps.length - 1) {
          stop();
          return prev;
        }
        return prev + 1;
      });
    }, 2000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [playing, steps.length, stop]);

  const step = steps[current]!;
  const order = step.order;

  return (
    <div className="relative overflow-hidden rounded-2xl border-gradient p-6 shadow-[0_24px_60px_-30px_var(--glow-primary)] sm:p-8">
      <RoutePath
        variant="wave"
        rider={false}
        highlight="none"
        className="pointer-events-none absolute -top-4 right-0 h-24 w-64 opacity-30"
      />
      <div className="relative mb-6 flex gap-1" aria-hidden="true">
        {steps.map((_, i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
            <div
              className="h-full w-full origin-left rounded-full bg-brand-gradient transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${i <= current ? 1 : 0})` }}
            />
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
          className="relative"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-lg font-semibold">{step.label}</h3>
            <OrderStatusBadge status={order.status} className="text-xs" />
          </div>

          <div className="mt-4 grid gap-3 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>AWB</span>
              <span className="font-mono text-foreground">{order.awb}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Service</span>
              <span className="text-foreground">{order.serviceType}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Pickup</span>
              <span className="text-foreground text-right max-w-[200px] truncate">
                {order.pickupAddress.line1}, {order.pickupAddress.city}
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Delivery</span>
              <span className="text-foreground text-right max-w-[200px] truncate">
                {order.deliveryAddress.line1}, {order.deliveryAddress.city}
              </span>
            </div>
            {step.rider && (
              <div className="flex justify-between text-muted-foreground">
                <span>Rider</span>
                <span className="text-foreground">{step.rider.name}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-border/50 pt-3 text-muted-foreground">
              <span>Total</span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatPaise(order.pricing.totalPaise)}
              </span>
            </div>
          </div>

          {step.notifications.length > 0 && (
            <div className="mt-4 rounded-lg border border-primary/20 bg-surface-indigo p-3">
              <p className="text-xs text-muted-foreground">
                Latest: {step.notifications[step.notifications.length - 1]!.title}
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="relative mt-6 flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          Step {current + 1} of {steps.length}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={reset}
            aria-label="Restart demo"
          >
            <RotateCcw className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={playing ? stop : play}
          >
            {playing ? (
              <><Pause className="mr-1 size-3.5" /> Pause</>
            ) : (
              <><Play className="mr-1 size-3.5" /> {current === steps.length - 1 ? "Done" : "Play"}</>
            )}
          </Button>
        </div>
      </div>

      <p className="mt-4 text-center text-[10px] text-muted-foreground/60">
        Sample data for demonstration purposes
      </p>
    </div>
  );
}

function LiveDemoClient() {
  const steps = useMemo(() => runDemoJourney(), []);

  if (steps.length === 0) return null;

  return (
    <section id="live-demo" className="relative overflow-hidden py-24 md:py-32 bg-card/50">
      <AmbientBackdrop tone="soft" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              See It In Action
            </h2>
            <p className="mt-4 text-muted-foreground">
              Watch a complete delivery journey unfold — from order creation to doorstep delivery.
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.2}>
          <div className="mx-auto mt-12 max-w-2xl">
            <LiveDemoInner steps={steps} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export const LiveDemoSection = dynamic(() => Promise.resolve(LiveDemoClient), {
  ssr: false,
  loading: () => (
    <section id="live-demo" className="py-24 md:py-32 bg-card/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
            See It In Action
          </h2>
          <p className="mt-4 text-muted-foreground">
            Watch a complete delivery journey unfold — from order creation to doorstep delivery.
          </p>
        </div>
        <div className="mx-auto mt-12 flex h-64 max-w-2xl items-center justify-center rounded-2xl border border-border bg-card">
          <p className="text-sm text-muted-foreground">Loading demo...</p>
        </div>
      </div>
    </section>
  ),
});
