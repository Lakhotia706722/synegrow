import { describe, it, expect } from "vitest";
import {
  parseCSV,
  autoMapColumns,
  mapRowsToOrders,
  validateRows,
  detectDuplicates,
  generateSampleCSV,
} from "@/features/orders/csv-parser";

describe("parseCSV", () => {
  it("parses simple CSV", () => {
    const result = parseCSV("name,city\nAlice,Mumbai\nBob,Delhi");
    expect(result.headers).toEqual(["name", "city"]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toEqual(["Alice", "Mumbai"]);
    expect(result.rows[1]).toEqual(["Bob", "Delhi"]);
  });

  it("handles quoted fields with commas", () => {
    const result = parseCSV('name,address\nAlice,"123 MG Road, Suite 4"');
    expect(result.rows[0]![1]).toBe("123 MG Road, Suite 4");
  });

  it("handles escaped double quotes", () => {
    const result = parseCSV('name\n"He said ""hello"""');
    expect(result.rows[0]![0]).toBe('He said "hello"');
  });

  it("returns empty for empty input", () => {
    const result = parseCSV("");
    expect(result.headers).toEqual([]);
    expect(result.rows).toEqual([]);
  });

  it("handles Windows line endings", () => {
    const result = parseCSV("a,b\r\n1,2\r\n3,4");
    expect(result.rows).toHaveLength(2);
  });

  it("skips blank lines", () => {
    const result = parseCSV("a\n1\n\n2\n");
    expect(result.rows).toHaveLength(2);
  });
});

describe("autoMapColumns", () => {
  it("maps standard headers to field names", () => {
    const mapping = autoMapColumns([
      "service_type",
      "pickup_line1",
      "delivery_pincode",
      "item_name",
      "weight_grams",
    ]);
    expect(mapping[0]).toBe("serviceType");
    expect(mapping[1]).toBe("pickupLine1");
    expect(mapping[2]).toBe("deliveryPinCode");
    expect(mapping[3]).toBe("itemName");
    expect(mapping[4]).toBe("weightGrams");
  });

  it("normalizes spaces and hyphens to underscores", () => {
    const mapping = autoMapColumns(["Service Type", "pickup-line1"]);
    expect(mapping[0]).toBe("serviceType");
    expect(mapping[1]).toBe("pickupLine1");
  });

  it("ignores unmapped columns", () => {
    const mapping = autoMapColumns(["unknown_column", "service_type"]);
    expect(mapping[0]).toBeUndefined();
    expect(mapping[1]).toBe("serviceType");
  });
});

describe("mapRowsToOrders", () => {
  it("produces valid order input from mapped rows", () => {
    const columnMapping: Record<number, string> = {
      0: "serviceType",
      1: "pickupLine1",
      2: "pickupPinCode",
      3: "deliveryLine1",
      4: "deliveryPinCode",
      5: "itemName",
      6: "itemSku",
      7: "itemQuantity",
      8: "itemValue",
      9: "weightGrams",
    };
    const rows = [
      ["sameDay", "123 MG Road", "400001", "456 Park St", "400002", "Face Cream", "SKU-001", "1", "499", "350"],
    ];
    const orders = mapRowsToOrders(rows, columnMapping, "MER-0001");
    expect(orders).toHaveLength(1);
    expect(orders[0]!.merchantId).toBe("MER-0001");
    expect(orders[0]!.serviceType).toBe("sameDay");
    expect(orders[0]!.items[0]!.name).toBe("Face Cream");
    expect(orders[0]!.weightGrams).toBe(350);
  });

  it("defaults missing fields gracefully", () => {
    const columnMapping: Record<number, string> = { 0: "deliveryPinCode" };
    const rows = [["400001"]];
    const orders = mapRowsToOrders(rows, columnMapping, "MER-0001");
    expect(orders[0]!.serviceType).toBe("sameDay");
    expect(orders[0]!.items[0]!.name).toBe("Item");
    expect(orders[0]!.weightGrams).toBe(500);
  });

  it("converts COD from rupees to paise", () => {
    const columnMapping: Record<number, string> = {
      0: "deliveryPinCode",
      1: "codAmountPaise",
    };
    const rows = [["400001", "499.50"]];
    const orders = mapRowsToOrders(rows, columnMapping, "MER-0001");
    expect(orders[0]!.codAmountPaise).toBe(49950);
  });
});

describe("validateRows", () => {
  const validRow = {
    merchantId: "MER-0001",
    serviceType: "sameDay" as const,
    // Phase 7.0: every order records its customer.
    customer: { name: "Test Customer", phone: "+919550000001" },
    pickupAddress: {
      line1: "123 MG Road",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: "400001",
      lat: 19.0,
      lng: 72.8,
    },
    deliveryAddress: {
      line1: "456 Park St",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: "400002",
      lat: 19.1,
      lng: 72.9,
    },
    items: [{ name: "Cream", sku: "SKU-001", quantity: 1, valuePaise: 49900 }],
    weightGrams: 350,
  };

  it("passes valid rows", () => {
    const result = validateRows([validRow]);
    expect(result.valid).toHaveLength(1);
    expect(result.errors).toHaveLength(0);
  });

  it("catches invalid service type", () => {
    const result = validateRows([
      { ...validRow, serviceType: "teleport" as "sameDay" },
    ]);
    expect(result.valid).toHaveLength(0);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("catches missing delivery address line1", () => {
    const result = validateRows([
      {
        ...validRow,
        deliveryAddress: { ...validRow.deliveryAddress, line1: "" },
      },
    ]);
    expect(result.valid).toHaveLength(0);
    expect(result.errors.some((e) => e.field.includes("deliveryAddress"))).toBe(true);
  });

  it("catches invalid weight", () => {
    const result = validateRows([{ ...validRow, weightGrams: -1 }]);
    expect(result.valid).toHaveLength(0);
    expect(result.errors.some((e) => e.field === "weightGrams")).toBe(true);
  });
});

describe("detectDuplicates", () => {
  const makeRow = (line1: string, pin: string, itemName: string) => ({
    merchantId: "MER-0001",
    serviceType: "sameDay" as const,
    customer: { name: "Test Customer", phone: "+919550000001" },
    pickupAddress: { line1: "X", city: "Y", state: "Z", pinCode: "400001", lat: 0, lng: 0 },
    deliveryAddress: { line1, city: "Mumbai", state: "Maharashtra", pinCode: pin, lat: 0, lng: 0 },
    items: [{ name: itemName, sku: "SKU", quantity: 1, valuePaise: 100 }],
    weightGrams: 500,
  });

  it("detects duplicate rows", () => {
    const rows = [
      makeRow("123 MG Road", "400001", "Cream"),
      makeRow("123 MG Road", "400001", "Cream"),
      makeRow("456 Park St", "400002", "Soap"),
    ];
    const dupes = detectDuplicates(rows);
    expect(dupes).toEqual([1]);
  });

  it("returns empty for no duplicates", () => {
    const rows = [
      makeRow("123 MG Road", "400001", "Cream"),
      makeRow("456 Park St", "400002", "Soap"),
    ];
    expect(detectDuplicates(rows)).toEqual([]);
  });
});

describe("generateSampleCSV", () => {
  it("produces parseable CSV with headers and rows", () => {
    const csv = generateSampleCSV();
    const result = parseCSV(csv);
    expect(result.headers.length).toBeGreaterThan(5);
    expect(result.rows.length).toBeGreaterThanOrEqual(2);
    expect(result.headers).toContain("service_type");
    expect(result.headers).toContain("delivery_pincode");
  });
});
