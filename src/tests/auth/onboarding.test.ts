import { describe, it, expect } from "vitest";
import {
  businessStepSchema,
  contactStepSchema,
  addressStepSchema,
  planStepSchema,
} from "@/features/onboarding/validation";
import {
  ONBOARDING_STEPS,
  STEP_LABELS,
  MERCHANT_CATEGORIES,
  CATEGORY_LABELS,
  INITIAL_ONBOARDING_DATA,
} from "@/features/onboarding/types";
import { PINCODE_MAP } from "@/lib/mock/seed/geography";

describe("onboarding types", () => {
  it("has 7 steps", () => {
    expect(ONBOARDING_STEPS).toHaveLength(7);
  });

  it("has labels for all steps", () => {
    for (const step of ONBOARDING_STEPS) {
      expect(STEP_LABELS[step]).toBeTruthy();
    }
  });

  it("has 10 merchant categories with labels", () => {
    expect(MERCHANT_CATEGORIES).toHaveLength(10);
    for (const cat of MERCHANT_CATEGORIES) {
      expect(CATEGORY_LABELS[cat]).toBeTruthy();
    }
  });

  it("initial data has empty fields", () => {
    expect(INITIAL_ONBOARDING_DATA.businessName).toBe("");
    expect(INITIAL_ONBOARDING_DATA.plan).toBe("starter");
  });
});

describe("businessStepSchema", () => {
  it("accepts valid business info", () => {
    const result = businessStepSchema.safeParse({
      businessName: "Test Business",
      category: "fashion",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty business name", () => {
    const result = businessStepSchema.safeParse({
      businessName: "",
      category: "fashion",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid category", () => {
    const result = businessStepSchema.safeParse({
      businessName: "Test",
      category: "invalid",
    });
    expect(result.success).toBe(false);
  });

  it("accepts valid GSTIN", () => {
    const result = businessStepSchema.safeParse({
      businessName: "Test",
      category: "electronics",
      gstin: "22AAAAA0000A1ZA",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid GSTIN format", () => {
    const result = businessStepSchema.safeParse({
      businessName: "Test",
      category: "electronics",
      gstin: "invalid-gstin",
    });
    expect(result.success).toBe(false);
  });
});

describe("contactStepSchema", () => {
  it("accepts valid contact info", () => {
    const result = contactStepSchema.safeParse({
      name: "Test User",
      email: "test@example.com",
      phone: "+919876543210",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid phone", () => {
    const result = contactStepSchema.safeParse({
      name: "Test",
      email: "test@example.com",
      phone: "1234567890",
    });
    expect(result.success).toBe(false);
  });
});

describe("addressStepSchema", () => {
  it("accepts valid address", () => {
    const result = addressStepSchema.safeParse({
      addressLine1: "123 Test Street",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: "400001",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid pin code (not 6 digits)", () => {
    const result = addressStepSchema.safeParse({
      addressLine1: "123 Test Street",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: "1234",
    });
    expect(result.success).toBe(false);
  });
});

describe("planStepSchema", () => {
  it("accepts valid plans", () => {
    expect(planStepSchema.safeParse({ plan: "starter" }).success).toBe(true);
    expect(planStepSchema.safeParse({ plan: "growth" }).success).toBe(true);
    expect(planStepSchema.safeParse({ plan: "enterprise" }).success).toBe(true);
  });

  it("rejects invalid plan", () => {
    expect(planStepSchema.safeParse({ plan: "free" }).success).toBe(false);
  });
});

describe("PINCODE_MAP integration", () => {
  it("contains Mumbai pincodes", () => {
    const entry = PINCODE_MAP.get("400069");
    expect(entry).toBeDefined();
    expect(entry?.city).toBe("Mumbai");
  });

  it("returns undefined for non-existent pincode", () => {
    expect(PINCODE_MAP.get("000000")).toBeUndefined();
  });
});
