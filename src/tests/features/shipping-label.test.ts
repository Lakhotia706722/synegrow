import { describe, it, expect } from "vitest";
import { generateLabelHTML } from "@/features/orders/shipping-label";
import { type Order } from "@/lib/types";

const mockOrder: Order = {
  id: "ORD-TEST-001",
  awb: "SYN1234567890",
  merchantId: "MER-0001",
  serviceType: "sameDay",
  status: "confirmed",
  pickupAddress: {
    line1: "123 MG Road",
    line2: "Floor 2",
    city: "Mumbai",
    state: "Maharashtra",
    pinCode: "400001",
    lat: 19.076,
    lng: 72.877,
  },
  deliveryAddress: {
    line1: "456 Park Street",
    city: "Delhi",
    state: "Delhi",
    pinCode: "110001",
    lat: 28.613,
    lng: 77.209,
  },
  items: [
    { name: "Organic Face Cream", sku: "SKU-001", quantity: 2, valuePaise: 49900 },
    { name: "Hair Oil", sku: "SKU-002", quantity: 1, valuePaise: 29900 },
  ],
  weightGrams: 500,
  codAmountPaise: 89900,
  pricing: {
    basePaise: 5000,
    distancePaise: 3000,
    weightSurchargePaise: 0,
    codFeePaise: 2500,
    surgePaise: 0,
    taxPaise: 1890,
    totalPaise: 12390,
  },
  timeline: [],
  createdAt: "2026-12-25T10:00:00Z",
  updatedAt: "2026-12-25T10:00:00Z",
};

describe("generateLabelHTML", () => {
  it("produces valid HTML document", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("</html>");
  });

  it("includes AWB number", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("SYN1234567890");
  });

  it("includes order ID", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("ORD-TEST-001");
  });

  it("includes pickup address", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("123 MG Road");
    expect(html).toContain("Floor 2");
    expect(html).toContain("400001");
  });

  it("includes delivery address", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("456 Park Street");
    expect(html).toContain("110001");
  });

  it("shows COD amount for COD orders", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("COD");
    expect(html).toContain("₹899.00");
  });

  it("shows PREPAID for non-COD orders", () => {
    const prepaidOrder = { ...mockOrder, codAmountPaise: undefined };
    const html = generateLabelHTML(prepaidOrder);
    expect(html).toContain("PREPAID");
  });

  it("includes all items", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("Organic Face Cream");
    expect(html).toContain("Hair Oil");
    expect(html).toContain("2x");
    expect(html).toContain("1x");
  });

  it("includes weight", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("500g");
  });

  it("includes service type label", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("Same-Day");
  });

  it("includes Synegrow branding", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("SYNEGROW INSTANT");
  });

  it("includes print styles", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("@page");
    expect(html).toContain("@media print");
  });

  it("formats total price in rupees", () => {
    const html = generateLabelHTML(mockOrder);
    expect(html).toContain("₹123.90");
  });
});
