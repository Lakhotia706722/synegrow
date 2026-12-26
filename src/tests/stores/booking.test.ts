import { describe, it, expect, beforeEach } from "vitest";
import { useBookingStore } from "@/stores/booking";

describe("Booking store", () => {
  beforeEach(() => {
    useBookingStore.getState().reset();
    localStorage.clear();
  });

  it("starts at step 0 with default data", () => {
    const state = useBookingStore.getState();
    expect(state.step).toBe(0);
    expect(state.data.customer.name).toBe("");
    expect(state.data.items).toHaveLength(1);
    expect(state.data.weightGrams).toBe(500);
    expect(state.data.isCod).toBe(false);
  });

  it("updates step", () => {
    useBookingStore.getState().setStep(3);
    expect(useBookingStore.getState().step).toBe(3);
  });

  it("updates partial data", () => {
    useBookingStore.getState().updateData({
      customer: { name: "Priya Sharma", phone: "+919876543210", email: "priya@example.com" },
    });
    expect(useBookingStore.getState().data.customer.name).toBe("Priya Sharma");
    expect(useBookingStore.getState().data.weightGrams).toBe(500);
  });

  it("persists to localStorage on update", () => {
    useBookingStore.getState().updateData({
      customer: { name: "Test", phone: "+91", email: "" },
    });
    const stored = localStorage.getItem("synegrow-booking");
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored!);
    expect(parsed.customer.name).toBe("Test");
  });

  it("persists step to localStorage", () => {
    useBookingStore.getState().setStep(5);
    const stored = localStorage.getItem("synegrow-booking-step");
    expect(stored).toBe("5");
  });

  it("reset clears state and localStorage", () => {
    useBookingStore.getState().updateData({
      customer: { name: "Test", phone: "", email: "" },
    });
    useBookingStore.getState().setStep(7);
    useBookingStore.getState().reset();

    expect(useBookingStore.getState().step).toBe(0);
    expect(useBookingStore.getState().data.customer.name).toBe("");
    expect(localStorage.getItem("synegrow-booking")).toBeNull();
    expect(localStorage.getItem("synegrow-booking-step")).toBeNull();
  });

  it("tracks COD configuration", () => {
    useBookingStore.getState().updateData({
      isCod: true,
      codAmountPaise: 49900,
    });
    const data = useBookingStore.getState().data;
    expect(data.isCod).toBe(true);
    expect(data.codAmountPaise).toBe(49900);
  });

  it("stores service type selection", () => {
    useBookingStore.getState().updateData({ serviceType: "instant" });
    expect(useBookingStore.getState().data.serviceType).toBe("instant");
  });

  it("stores pricing breakdown", () => {
    const pricing = {
      basePaise: 5000,
      distancePaise: 2000,
      weightSurchargePaise: 0,
      codFeePaise: 0,
      surgePaise: 0,
      taxPaise: 1260,
      totalPaise: 8260,
    };
    useBookingStore.getState().updateData({ pricing });
    expect(useBookingStore.getState().data.pricing?.totalPaise).toBe(8260);
  });
});
