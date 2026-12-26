"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "motion/react";
import { Reveal } from "@/components/motion/reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { runDemoJourney, type JourneyStep } from "@/lib/mock/demo-journey";
import { Play, Pause, RotateCcw } from "lucide-react";

const STATUS_COLORS: Record<string, "default" | "success" | "warning" | "destructive"> = {
  created: "default",
  confirmed: "default",
  assigned: "warning",
  pickedUp: "warning",
  inTransit: "warning",
  outForDelivery: "warning",
  delivered: "success",
};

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
    <div className="rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-8">
      <div className="mb-6 flex gap-1">
        {steps.map((_, i) => (
          <div
            key={i}
            className="h-1 flex-1 rounded-full transition-colors duration-300"
            style={{
              backgroundColor:
                i <= current ? "var(--primary)" : "var(--border)",
            }}
          />
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-lg font-semibold">{step.label}</h3>
            <Badge variant={STATUS_COLORS[order.status] ?? "default"}>
              {order.status}
            </Badge>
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
            <div className="mt-4 rounded-lg bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">
                Latest: {step.notifications[step.notifications.length - 1]!.title}
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-6 flex items-center justify-between">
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
    <section id="live-demo" className="py-24 md:py-32 bg-card/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
