import { type ServiceType } from "@/lib/types";
import { type CreateOrderInput } from "@/lib/validations/order";
import { createOrderSchema, normalizeIndianPhone } from "@/lib/validations/order";
import { PINCODE_MAP, getHubForPincode } from "@/lib/mock/seed/geography";

export interface CSVParseResult {
  headers: string[];
  rows: string[][];
}

export interface CSVValidationError {
  row: number;
  field: string;
  message: string;
}

export interface CSVValidationResult {
  valid: CreateOrderInput[];
  errors: CSVValidationError[];
  duplicateIndices: number[];
}

export function parseCSV(text: string): CSVParseResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = parseLine(lines[0]!);
  const rows = lines.slice(1).map(parseLine);
  return { headers, rows };
}

function parseLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
  }
  fields.push(current.trim());
  return fields;
}

const COLUMN_MAP: Record<string, string> = {
  "customer_name": "customerName",
  "customer": "customerName",
  "name": "customerName",
  "customer_phone": "customerPhone",
  "customer_mobile": "customerPhone",
  "phone": "customerPhone",
  "mobile": "customerPhone",
  "customer_email": "customerEmail",
  "email": "customerEmail",
  "service_type": "serviceType",
  "servicetype": "serviceType",
  "service": "serviceType",
  "pickup_line1": "pickupLine1",
  "pickup_address": "pickupLine1",
  "pickup_city": "pickupCity",
  "pickup_state": "pickupState",
  "pickup_pincode": "pickupPinCode",
  "pickup_pin": "pickupPinCode",
  "delivery_line1": "deliveryLine1",
  "delivery_address": "deliveryLine1",
  "delivery_city": "deliveryCity",
  "delivery_state": "deliveryState",
  "delivery_pincode": "deliveryPinCode",
  "delivery_pin": "deliveryPinCode",
  "item_name": "itemName",
  "item_sku": "itemSku",
  "item_quantity": "itemQuantity",
  "item_qty": "itemQuantity",
  "item_value": "itemValue",
  "weight": "weightGrams",
  "weight_grams": "weightGrams",
  "cod_amount": "codAmountPaise",
  "cod": "codAmountPaise",
};

export function autoMapColumns(headers: string[]): Record<number, string> {
  const mapping: Record<number, string> = {};
  headers.forEach((h, i) => {
    const normalized = h.toLowerCase().replace(/[\s-]/g, "_");
    if (COLUMN_MAP[normalized]) {
      mapping[i] = COLUMN_MAP[normalized];
    }
  });
  return mapping;
}

export function mapRowsToOrders(
  rows: string[][],
  columnMapping: Record<number, string>,
  merchantId: string,
): CreateOrderInput[] {
  return rows.map((row) => {
    const get = (field: string): string => {
      const idx = Object.entries(columnMapping).find(([, v]) => v === field)?.[0];
      return idx !== undefined ? (row[Number(idx)] ?? "") : "";
    };

    const pickupPin = get("pickupPinCode");
    const deliveryPin = get("deliveryPinCode");
    const pickupHub = getHubForPincode(pickupPin);
    const deliveryHub = getHubForPincode(deliveryPin);
    const pickupEntry = PINCODE_MAP.get(pickupPin);
    const deliveryEntry = PINCODE_MAP.get(deliveryPin);

    const email = get("customerEmail");
    const codStr = get("codAmountPaise");
    const codAmount = codStr ? Math.round(Number(codStr) * 100) : undefined;

    return {
      merchantId,
      serviceType: (get("serviceType") || "sameDay") as ServiceType,
      // Missing name/phone stay empty so validation reports the row instead of guessing.
      customer: {
        name: get("customerName"),
        phone: normalizeIndianPhone(get("customerPhone")),
        ...(email ? { email } : {}),
      },
      pickupAddress: {
        line1: get("pickupLine1") || "Merchant Address",
        city: get("pickupCity") || pickupEntry?.city || "",
        state: get("pickupState") || pickupEntry?.state || "",
        pinCode: pickupPin,
        lat: pickupHub?.lat ?? 0,
        lng: pickupHub?.lng ?? 0,
      },
      deliveryAddress: {
        line1: get("deliveryLine1"),
        city: get("deliveryCity") || deliveryEntry?.city || "",
        state: get("deliveryState") || deliveryEntry?.state || "",
        pinCode: deliveryPin,
        lat: deliveryHub?.lat ?? 0,
        lng: deliveryHub?.lng ?? 0,
      },
      items: [{
        name: get("itemName") || "Item",
        sku: get("itemSku") || "SKU-CSV",
        quantity: Number(get("itemQuantity")) || 1,
        valuePaise: Math.round((Number(get("itemValue")) || 0) * 100),
      }],
      weightGrams: Number(get("weightGrams")) || 500,
      codAmountPaise: codAmount && codAmount > 0 ? codAmount : undefined,
    };
  });
}

export function validateRows(rows: CreateOrderInput[]): CSVValidationResult {
  const valid: CreateOrderInput[] = [];
  const errors: CSVValidationError[] = [];

  rows.forEach((row, i) => {
    const result = createOrderSchema.safeParse(row);
    if (result.success) {
      valid.push(result.data);
    } else {
      for (const issue of result.error.issues) {
        errors.push({
          row: i + 1,
          field: issue.path.join("."),
          message: issue.message,
        });
      }
    }
  });

  const duplicateIndices = detectDuplicates(rows);

  return { valid, errors, duplicateIndices };
}

export function detectDuplicates(rows: CreateOrderInput[]): number[] {
  const seen = new Set<string>();
  const dupes: number[] = [];

  rows.forEach((row, i) => {
    const key = `${row.deliveryAddress.pinCode}|${row.deliveryAddress.line1}|${row.items.map((it) => it.name).join(",")}`;
    if (seen.has(key)) {
      dupes.push(i);
    } else {
      seen.add(key);
    }
  });

  return dupes;
}

export function generateSampleCSV(): string {
  return [
    "customer_name,customer_phone,service_type,pickup_line1,pickup_city,pickup_state,pickup_pincode,delivery_line1,delivery_city,delivery_state,delivery_pincode,item_name,item_sku,item_quantity,item_value,weight_grams,cod_amount",
    // Sample people and numbers are fictional. PINs are in the service network and the
    // services have no cut-off, so the template imports at any time of day.
    '"Asha Verma",9550000101,onDemand,"12 Andheri Kurla Road",Mumbai,Maharashtra,400069,"4 Lokhandwala Complex",Mumbai,Maharashtra,400058,"Organic Face Cream",SKU-001,1,499,350,0',
    '"Rohan Iyer",9550000102,nextDay,"12 Andheri Kurla Road",Mumbai,Maharashtra,400069,"80 Feet Road, Koramangala",Bangalore,Karnataka,560034,"Cotton T-Shirt",SKU-002,2,899,500,899',
  ].join("\n");
}
