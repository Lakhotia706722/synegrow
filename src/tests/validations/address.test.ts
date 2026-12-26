import { describe, it, expect } from "vitest";
import { addressSchema } from "@/lib/validations/address";

describe("addressSchema", () => {
  const validAddress = {
    line1: "123 Main Street",
    city: "Mumbai",
    state: "Maharashtra",
    pinCode: "400069",
    lat: 19.076,
    lng: 72.877,
  };

  it("accepts a valid address", () => {
    const result = addressSchema.safeParse(validAddress);
    expect(result.success).toBe(true);
  });

  it("accepts address with optional fields", () => {
    const result = addressSchema.safeParse({
      ...validAddress,
      line2: "Apt 4B",
      landmark: "Near station",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid pincode (not 6 digits)", () => {
    expect(addressSchema.safeParse({ ...validAddress, pinCode: "12345" }).success).toBe(false);
    expect(addressSchema.safeParse({ ...validAddress, pinCode: "1234567" }).success).toBe(false);
    expect(addressSchema.safeParse({ ...validAddress, pinCode: "abcdef" }).success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const { line1: _line1, ...noLine1 } = validAddress;
    void _line1;
    expect(addressSchema.safeParse(noLine1).success).toBe(false);

    const { city: _city, ...noCity } = validAddress;
    void _city;
    expect(addressSchema.safeParse(noCity).success).toBe(false);
  });
});
