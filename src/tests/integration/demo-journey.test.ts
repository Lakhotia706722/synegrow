import { describe, it, expect } from "vitest";
import { runDemoJourney } from "@/lib/mock/demo-journey";

describe("Demo journey — full delivery lifecycle", () => {
  it("completes the full journey from create to delivered", () => {
    const steps = runDemoJourney();

    expect(steps.length).toBe(7);

    // Step 1: Order created
    expect(steps[0]!.label).toBe("Order created");
    expect(steps[0]!.order.status).toBe("created");
    expect(steps[0]!.details?.pricing).toBeDefined();

    // Step 2: Confirmed
    expect(steps[1]!.label).toBe("Order confirmed");
    expect(steps[1]!.order.status).toBe("confirmed");

    // Step 3: Assigned
    expect(steps[2]!.label).toBe("Rider assigned");
    expect(steps[2]!.order.status).toBe("assigned");
    expect(steps[2]!.order.riderId).toBeTruthy();
    expect(steps[2]!.rider).toBeDefined();
    expect(steps[2]!.rider!.status).toBe("busy");

    // Step 4: Picked up
    expect(steps[3]!.label).toBe("Package picked up");
    expect(steps[3]!.order.status).toBe("pickedUp");

    // Step 5: In transit
    expect(steps[4]!.label).toBe("In transit");
    expect(steps[4]!.order.status).toBe("inTransit");

    // Step 6: Out for delivery
    expect(steps[5]!.label).toBe("Out for delivery");
    expect(steps[5]!.order.status).toBe("outForDelivery");

    // Step 7: Delivered
    expect(steps[6]!.label).toBe("Delivered");
    expect(steps[6]!.order.status).toBe("delivered");
    expect(steps[6]!.rider!.status).toBe("available");
    expect(steps[6]!.rider!.deliveriesToday).toBeGreaterThan(0);
  });

  it("generates notifications at key status changes", () => {
    const steps = runDemoJourney();
    const finalStep = steps[steps.length - 1]!;
    expect(finalStep.notifications.length).toBeGreaterThanOrEqual(4);

    const types = finalStep.notifications.map((n) => n.type);
    expect(types).toContain("order_created");
    expect(types).toContain("order_assigned");
    expect(types).toContain("order_picked_up");
    expect(types).toContain("order_delivered");
  });

  it("is deterministic — same results every time", () => {
    const a = runDemoJourney();
    const b = runDemoJourney();
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i++) {
      expect(a[i]!.label).toBe(b[i]!.label);
      expect(a[i]!.order.status).toBe(b[i]!.order.status);
    }
  });

  it("pricing is calculated with valid paise amounts", () => {
    const steps = runDemoJourney();
    const pricing = steps[0]!.order.pricing;
    expect(pricing.totalPaise).toBeGreaterThan(0);
    expect(Number.isInteger(pricing.totalPaise)).toBe(true);
    expect(pricing.basePaise).toBe(4900); // instant base
  });
});
