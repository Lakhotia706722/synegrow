import { describe, it, expect } from "vitest";
import { createOrderSchema } from "@/lib/validations/order";

const validAddress = {
  line1: "123 Main Street",
  city: "Mumbai",
  state: "Maharashtra",
  pinCode: "400069",
  lat: 19.076,
  lng: 72.877,
};

const validInput = {
  merchantId: "MER-001",
  serviceType: "instant" as const,
  // Phase 7.0: every order records its customer.
  customer: { name: "Test Customer", phone: "+919550000001" },
  pickupAddress: validAddress,
  deliveryAddress: { ...validAddress, pinCode: "400058" },
  items: [{ name: "Widget", sku: "W-001", quantity: 1, valuePaise: 10000 }],
  weightGrams: 500,
};

describe("createOrderSchema", () => {
  it("accepts valid order input", () => {
    expect(createOrderSchema.safeParse(validInput).success).toBe(true);
  });

  it("accepts order with optional COD and dimensions", () => {
    const input = {
      ...validInput,
      codAmountPaise: 50000,
      dimensions: { lengthCm: 10, widthCm: 10, heightCm: 5 },
    };
    expect(createOrderSchema.safeParse(input).success).toBe(true);
  });

  it("rejects empty items array", () => {
    expect(createOrderSchema.safeParse({ ...validInput, items: [] }).success).toBe(false);
  });

  it("rejects negative weight", () => {
    expect(createOrderSchema.safeParse({ ...validInput, weightGrams: -100 }).success).toBe(false);
  });

  it("rejects zero weight", () => {
    expect(createOrderSchema.safeParse({ ...validInput, weightGrams: 0 }).success).toBe(false);
  });

  it("rejects invalid service type", () => {
    expect(
      createOrderSchema.safeParse({ ...validInput, serviceType: "express" }).success,
    ).toBe(false);
  });

  it("rejects missing merchantId", () => {
    const { merchantId: _merchantId, ...noMerchant } = validInput;
    void _merchantId;
    expect(createOrderSchema.safeParse(noMerchant).success).toBe(false);
  });
});
