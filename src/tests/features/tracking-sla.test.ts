import { describe, it, expect } from "vitest";
import {
  deadlineOf,
  deliveredAtOf,
  deliveryDurationMinutes,
  evaluateSla,
  needsAttention,
  wasDeliveredOnTime,
  DEFAULT_SLA_THRESHOLDS,
} from "@/features/tracking";
import { computeKPIs, isOnTime } from "@/features/analytics";
import { type Order } from "@/lib/types";
import { addMinutes, makeOrder } from "../fixtures/analytics-orders";

const T0 = "2026-12-01T10:00:00.000Z";
const at = (min: number) => new Date(new Date(T0).getTime() + min * 60_000);

/** An instant (60-minute) order created at T0 with an explicit promise. */
function order(overrides: Partial<Order> = {}): Order {
  return {
    ...makeOrder({ createdAt: T0, serviceType: "instant", status: "inTransit" }),
    deliveredAt: undefined,
    promisedBy: addMinutes(T0, 60),
    ...overrides,
  };
}

describe("deadlineOf", () => {
  it("uses the order's promise when it has one", () => {
    const d = deadlineOf(order({ promisedBy: addMinutes(T0, 45) }));
    expect(d).toEqual({ at: at(45).getTime(), source: "promised" });
  });

  it("falls back to the service standard when the promise is missing", () => {
    const d = deadlineOf(order({ promisedBy: undefined, serviceType: "sameDay" }));
    expect(d).toEqual({ at: at(480).getTime(), source: "service_standard" });
  });

  it("falls back when the promise is not a valid time", () => {
    expect(deadlineOf(order({ promisedBy: "not-a-date" }))?.source).toBe("service_standard");
  });

  it("is undefined when neither a promise nor a creation time is usable", () => {
    expect(deadlineOf(order({ promisedBy: undefined, createdAt: "garbage" }))).toBeUndefined();
  });
});

describe("delivery completion uses deliveredAt, not updatedAt", () => {
  it("measures duration to deliveredAt even when the order was updated later", () => {
    const o = order({ status: "delivered", deliveredAt: addMinutes(T0, 40), updatedAt: addMinutes(T0, 300) });
    expect(deliveredAtOf(o)).toBe(at(40).getTime());
    expect(deliveryDurationMinutes(o)).toBe(40);
    expect(wasDeliveredOnTime(o)).toBe(true);
    expect(isOnTime(o)).toBe(true);
  });

  it("does not take updatedAt as the delivery time when deliveredAt is missing", () => {
    const o = order({ status: "delivered", deliveredAt: undefined, updatedAt: addMinutes(T0, 30) });
    expect(deliveredAtOf(o)).toBeUndefined();
    expect(deliveryDurationMinutes(o)).toBeUndefined();
    expect(wasDeliveredOnTime(o)).toBeUndefined();
    expect(isOnTime(o)).toBe(false);
  });

  it("ignores deliveredAt on an order that isn't delivered", () => {
    expect(deliveredAtOf(order({ status: "outForDelivery", deliveredAt: addMinutes(T0, 10) }))).toBeUndefined();
  });
});

describe("evaluateSla", () => {
  it("on time: delivered before the deadline", () => {
    const e = evaluateSla(order({ status: "delivered", deliveredAt: addMinutes(T0, 55) }), at(500));
    expect(e).toMatchObject({ state: "on_time", completedAt: at(55).toISOString(), deadlineSource: "promised" });
    expect(e.minutesLate).toBeUndefined();
  });

  it("on time when delivered exactly at the deadline", () => {
    expect(evaluateSla(order({ status: "delivered", deliveredAt: addMinutes(T0, 60) }), at(61)).state).toBe("on_time");
  });

  it("late: delivered after the deadline, with severity", () => {
    const minor = evaluateSla(order({ status: "delivered", deliveredAt: addMinutes(T0, 70) }), at(500));
    expect(minor).toMatchObject({ state: "late", minutesLate: 10, severity: "minor" });
    const moderate = evaluateSla(order({ status: "delivered", deliveredAt: addMinutes(T0, 100) }), at(500));
    expect(moderate).toMatchObject({ state: "late", minutesLate: 40, severity: "moderate" });
    const severe = evaluateSla(order({ status: "delivered", deliveredAt: addMinutes(T0, 200) }), at(500));
    expect(severe).toMatchObject({ state: "late", minutesLate: 140, severity: "severe" });
  });

  it("unknown, never on time, when a delivered order has no delivery time", () => {
    const e = evaluateSla(order({ status: "delivered", deliveredAt: undefined }), at(30));
    expect(e).toMatchObject({ state: "unknown", reason: "missing_delivered_at" });
    expect(e.completedAt).toBeUndefined();
  });

  it("not applicable for cancelled and returned orders", () => {
    expect(evaluateSla(order({ status: "cancelled" }), at(500))).toMatchObject({ state: "not_applicable", reason: "cancelled" });
    expect(evaluateSla(order({ status: "rto" }), at(500))).toMatchObject({ state: "not_applicable", reason: "returned" });
  });

  it("on track early in the window", () => {
    const e = evaluateSla(order(), at(10));
    expect(e).toMatchObject({ state: "on_track", minutesToDeadline: 50 });
  });

  it("at risk when little of the window is left (25% of 60 min = 15 min)", () => {
    expect(evaluateSla(order(), at(44)).state).toBe("on_track");
    expect(evaluateSla(order(), at(46))).toMatchObject({ state: "at_risk", reason: "deadline_near", minutesToDeadline: 14 });
  });

  it("uses the minimum buffer for short windows", () => {
    const short = order({ promisedBy: addMinutes(T0, 20) });
    expect(evaluateSla(short, at(11)).state).toBe("at_risk");
  });

  it("at risk when the ETA is after the deadline", () => {
    const e = evaluateSla(order(), at(10), { etaAt: at(75).toISOString() });
    expect(e).toMatchObject({ state: "at_risk", reason: "eta_after_deadline" });
  });

  it("an ETA inside the deadline keeps it on track", () => {
    expect(evaluateSla(order(), at(10), { etaAt: at(40).toISOString() }).state).toBe("on_track");
  });

  it("at risk after a failed attempt, while the deadline hasn't passed", () => {
    expect(evaluateSla(order({ status: "failed" }), at(20))).toMatchObject({ state: "at_risk", reason: "failed_attempt" });
  });

  it("breached once the deadline passes without delivery", () => {
    const e = evaluateSla(order({ status: "outForDelivery" }), at(90));
    expect(e).toMatchObject({ state: "breached", minutesLate: 30, severity: "moderate" });
    expect(needsAttention(e)).toBe(true);
  });

  it("evaluates a missing promise against the service standard", () => {
    const e = evaluateSla(order({ promisedBy: undefined, serviceType: "nextDay" }), at(60));
    expect(e).toMatchObject({ state: "on_track", deadlineSource: "service_standard", deadline: at(1440).toISOString() });
  });

  it("unknown when no deadline can be worked out", () => {
    expect(evaluateSla(order({ promisedBy: undefined, createdAt: "bad" }), at(10))).toMatchObject({
      state: "unknown",
      reason: "missing_deadline",
    });
  });

  it("thresholds are configurable", () => {
    const strict = { ...DEFAULT_SLA_THRESHOLDS, atRiskShare: 0.9 };
    expect(evaluateSla(order(), at(10), { thresholds: strict }).state).toBe("at_risk");
  });

  it("gives the same result for the same order and time, whoever asks", () => {
    const o = order({ status: "delivered", deliveredAt: addMinutes(T0, 75) });
    expect(evaluateSla(o, at(100))).toEqual(evaluateSla(structuredClone(o), at(100)));
  });
});

describe("analytics agrees with the SLA engine", () => {
  it("on-time rate counts the same orders the SLA engine calls on time", () => {
    const orders = [
      order({ status: "delivered", deliveredAt: addMinutes(T0, 30) }),
      order({ status: "delivered", deliveredAt: addMinutes(T0, 90) }),
      order({ status: "delivered", deliveredAt: undefined }),
      order({ status: "cancelled" }),
    ];
    const sla = orders.map((o) => evaluateSla(o, at(1000)).state);
    expect(sla).toEqual(["on_time", "late", "unknown", "not_applicable"]);
    expect(computeKPIs(orders).onTimeRate).toBe(50);
  });
});
