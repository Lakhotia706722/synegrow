import { describe, it, expect, vi, afterEach } from "vitest";
import {
  ORDER_EXPORT_HEADERS,
  escapeCSVField,
  exportFilename,
  exportToCSV,
  ordersToCSVRows,
  toCSV,
} from "@/features/analytics";
import { parseCSV } from "@/features/orders/csv-parser";
import { makeOrder } from "../fixtures/analytics-orders";

describe("escapeCSVField", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(escapeCSVField("a,b")).toBe('"a,b"');
    expect(escapeCSVField('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCSVField("line1\nline2")).toBe('"line1\nline2"');
  });

  it("neutralises spreadsheet formulas", () => {
    expect(escapeCSVField("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(escapeCSVField("+cmd")).toBe("'+cmd");
    expect(escapeCSVField("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCSVField("-cmd")).toBe("'-cmd");
  });

  it("leaves negative numbers and plain text alone", () => {
    expect(escapeCSVField("-12.50")).toBe("-12.50");
    expect(escapeCSVField("Mumbai")).toBe("Mumbai");
  });
});

describe("toCSV", () => {
  it("round-trips through the project's CSV parser", () => {
    const csv = toCSV(["City", "Note"], [["Mumbai", "Fast, reliable"], ["Pune", 'Said "ok"']]);
    expect(parseCSV(csv)).toEqual({
      headers: ["City", "Note"],
      rows: [
        ["Mumbai", "Fast, reliable"],
        ["Pune", 'Said "ok"'],
      ],
    });
  });
});

describe("ordersToCSVRows", () => {
  it("distinguishes COD from prepaid and converts paise to rupees", () => {
    const [cod, prepaid] = ordersToCSVRows([
      makeOrder({ codAmountPaise: 125_050 }),
      makeOrder(),
    ]);
    const col = (name: string) => ORDER_EXPORT_HEADERS.indexOf(name);
    expect(cod?.[col("Payment Mode")]).toBe("COD");
    expect(cod?.[col("COD Amount (INR)")]).toBe("1250.50");
    expect(cod?.[col("Shipping Charge (INR)")]).toBe("71.98");
    expect(prepaid?.[col("Payment Mode")]).toBe("Prepaid");
    expect(prepaid?.[col("COD Amount (INR)")]).toBe("0.00");
    expect(cod).toHaveLength(ORDER_EXPORT_HEADERS.length);
  });
});

describe("exportFilename", () => {
  it("is dated in local time", () => {
    expect(exportFilename("orders", new Date(2026, 0, 5))).toBe("synegrow-orders-2026-01-05.csv");
  });
});

describe("exportToCSV", () => {
  afterEach(() => vi.restoreAllMocks());

  it("downloads a UTF-8 CSV blob and releases the object URL", () => {
    const created: Blob[] = [];
    Object.assign(URL, {
      createObjectURL: vi.fn((b: Blob) => {
        created.push(b);
        return "blob:test";
      }),
      revokeObjectURL: vi.fn(),
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    exportToCSV(["A"], [["1"]], "file.csv");

    expect(click).toHaveBeenCalledOnce();
    expect(created[0]?.type).toContain("text/csv");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });
});
