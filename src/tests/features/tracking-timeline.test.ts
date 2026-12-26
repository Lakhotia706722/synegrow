import { describe, it, expect } from "vitest";
import { buildTimeline, sortEvents, timelineProgress } from "@/features/tracking";
import { type OrderStatus, type TrackingEvent } from "@/lib/types";

const T0 = new Date("2026-12-01T10:00:00.000Z").getTime();
const t = (min: number) => new Date(T0 + min * 60_000).toISOString();

let n = 0;
function ev(status: OrderStatus, min: number | null, extra: Partial<TrackingEvent> = {}): TrackingEvent {
  n += 1;
  return {
    id: `EV-${n}`,
    orderId: "ORD-1",
    status,
    timestamp: min === null ? "" : t(min),
    description: `Rider Arjun Mehta: ${status}`,
    ...extra,
  };
}

describe("sortEvents", () => {
  it("orders events oldest first regardless of input order", () => {
    const a = ev("created", 0), b = ev("confirmed", 1), c = ev("assigned", 5);
    expect(sortEvents([c, a, b]).map((e) => e.id)).toEqual([a.id, b.id, c.id]);
  });

  it("keeps an untimed event right after the event recorded before it", () => {
    const a = ev("created", 0), b = ev("confirmed", null), c = ev("assigned", 5);
    expect(sortEvents([a, b, c]).map((e) => e.id)).toEqual([a.id, b.id, c.id]);
  });
});

describe("buildTimeline: states", () => {
  it("marks the latest step current and the rest of the path upcoming", () => {
    const entries = buildTimeline(
      { status: "pickedUp", createdAt: t(0) },
      [ev("created", 0), ev("confirmed", 1), ev("assigned", 3), ev("pickedUp", 12)],
      { audience: "merchant" },
    );
    expect(entries.map((e) => [e.kind, e.state])).toEqual([
      ["created", "completed"],
      ["confirmed", "completed"],
      ["assigned", "completed"],
      ["pickedUp", "current"],
      ["inTransit", "upcoming"],
      ["outForDelivery", "upcoming"],
      ["delivered", "upcoming"],
    ]);
    expect(timelineProgress(entries)).toEqual({ completed: 3, current: 1, upcoming: 3, failed: 0 });
  });

  it("a delivered order is complete, with nothing current or upcoming", () => {
    const entries = buildTimeline(
      { status: "delivered", createdAt: t(0) },
      [ev("created", 0), ev("confirmed", 1), ev("assigned", 2), ev("pickedUp", 10), ev("inTransit", 20), ev("outForDelivery", 35), ev("delivered", 55)],
      { audience: "admin" },
    );
    expect(entries.every((e) => e.state === "completed")).toBe(true);
    expect(entries.at(-1)?.kind).toBe("delivered");
  });

  it("failed attempt, reattempt, and a second failure then RTO", () => {
    const entries = buildTimeline(
      { status: "rto", createdAt: t(0) },
      [
        ev("created", 0), ev("confirmed", 1), ev("assigned", 2), ev("pickedUp", 10), ev("inTransit", 20),
        ev("outForDelivery", 35),
        ev("failed", 50, { reason: "customer_unavailable" }),
        ev("outForDelivery", 120),
        ev("failed", 140, { reason: "address_issue" }),
        ev("rto", 200),
      ],
      { audience: "merchant" },
    );
    const tail = entries.slice(5).map((e) => [e.kind, e.state, e.reason]);
    expect(tail).toEqual([
      ["outForDelivery", "completed", undefined],
      ["failed", "failed", "Customer unavailable"],
      ["reattempt", "completed", undefined],
      ["failed", "failed", "Address issue"],
      ["rto", "failed", undefined],
    ]);
    expect(entries.some((e) => e.state === "upcoming" || e.state === "current")).toBe(false);
  });

  it("after a failure awaiting a decision, promises no next step", () => {
    const entries = buildTimeline(
      { status: "failed", createdAt: t(0) },
      [ev("created", 0), ev("outForDelivery", 35), ev("failed", 50, { reason: "other" })],
      { audience: "merchant" },
    );
    expect(entries.at(-1)).toMatchObject({ kind: "failed", state: "failed" });
    expect(entries.filter((e) => e.state === "upcoming")).toHaveLength(0);
  });

  it("a cancelled order ends on a failed-state entry", () => {
    const entries = buildTimeline({ status: "cancelled", createdAt: t(0) }, [ev("created", 0), ev("cancelled", 5)], { audience: "merchant" });
    expect(entries.map((e) => [e.kind, e.state])).toEqual([["created", "completed"], ["cancelled", "failed"]]);
  });
});

describe("buildTimeline: missing data", () => {
  it("fills steps the order passed without an event, untimed", () => {
    const entries = buildTimeline({ status: "inTransit", createdAt: t(0) }, [ev("pickedUp", 12), ev("inTransit", 20)], { audience: "merchant" });
    expect(entries.slice(0, 5).map((e) => [e.kind, e.at])).toEqual([
      ["created", t(0)],
      ["confirmed", undefined],
      ["assigned", undefined],
      ["pickedUp", t(12)],
      ["inTransit", t(20)],
    ]);
  });

  it("an event without a valid timestamp has no time rather than a wrong one", () => {
    const entries = buildTimeline({ status: "confirmed", createdAt: t(0) }, [ev("created", 0), ev("confirmed", null)], { audience: "merchant" });
    expect(entries[1]).toMatchObject({ kind: "confirmed", state: "current" });
    expect(entries[1]?.at).toBeUndefined();
  });

  it("an order with no events still shows where it is", () => {
    const entries = buildTimeline({ status: "created", createdAt: t(0) }, [], { audience: "public" });
    expect(entries[0]).toMatchObject({ kind: "created", state: "current", at: t(0) });
    expect(entries.filter((e) => e.state === "upcoming")).toHaveLength(6);
  });
});

describe("buildTimeline: audience visibility", () => {
  const events = [
    ev("created", 0),
    ev("assigned", 3, { actor: "RDR-1" }),
    ev("assigned", 4, { visibility: "internal", description: "Offer declined by Arjun; re-offered" }),
    ev("outForDelivery", 35),
    ev("failed", 50, { reason: "customer_refused" }),
  ];

  it("public: drops internal events, uses fixed titles, never shows descriptions or reasons", () => {
    const entries = buildTimeline({ status: "failed", createdAt: t(0) }, events, { audience: "public" });
    expect(entries.some((e) => e.id === events[2]!.id)).toBe(false);
    for (const e of entries) {
      expect(e.description).toBeUndefined();
      expect(e.reason).toBeUndefined();
      expect(e.title).not.toMatch(/Arjun/);
    }
    expect(entries.find((e) => e.kind === "failed")?.title).toBe("Delivery attempt unsuccessful");
  });

  it("merchant and admin see internal events, descriptions and failure reasons", () => {
    for (const audience of ["merchant", "admin"] as const) {
      const entries = buildTimeline({ status: "failed", createdAt: t(0) }, events, { audience });
      expect(entries.some((e) => e.id === events[2]!.id)).toBe(true);
      expect(entries.find((e) => e.kind === "failed")).toMatchObject({ reason: "Customer refused", title: "Delivery attempt failed" });
    }
  });

  it("rider: no internal events, but descriptions and reasons", () => {
    const entries = buildTimeline({ status: "failed", createdAt: t(0) }, events, { audience: "rider" });
    expect(entries.some((e) => e.id === events[2]!.id)).toBe(false);
    expect(entries.find((e) => e.kind === "failed")?.reason).toBe("Customer refused");
  });
});
