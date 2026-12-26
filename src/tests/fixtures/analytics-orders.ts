import { type Order, type OrderStatus, type Rider, type ServiceType } from "@/lib/types";

let seq = 0;

/** Local-time instant, so day/week bucketing is deterministic regardless of the machine's TZ. */
export function at(y: number, m: number, d: number, h = 10, min = 0): string {
  return new Date(y, m - 1, d, h, min).toISOString();
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

// 4900 base + 1200 distance = 6100 taxable; 18% GST = 1098; total 7198.
export const STD_TOTAL = 7198;
export const STD_TAX = 1098;

interface OrderInput {
  status?: OrderStatus;
  serviceType?: ServiceType;
  merchantId?: string;
  createdAt?: string;
  /** Minutes from createdAt to updatedAt. */
  durationMin?: number;
  city?: string;
  pinCode?: string;
  codAmountPaise?: number;
  riderId?: string;
  totalPaise?: number;
}

export function makeOrder(input: OrderInput = {}): Order {
  seq += 1;
  const createdAt = input.createdAt ?? at(2026, 12, 1);
  const total = input.totalPaise ?? STD_TOTAL;
  const tax = input.totalPaise === undefined ? STD_TAX : Math.round(total * (18 / 118));
  const base = total - tax;
  const status = input.status ?? "delivered";
  const updatedAt = addMinutes(createdAt, input.durationMin ?? 30);
  return {
    id: `ORD-T${String(seq).padStart(4, "0")}`,
    awb: `SGTEST${String(seq).padStart(6, "0")}`,
    merchantId: input.merchantId ?? "MER-A",
    serviceType: input.serviceType ?? "instant",
    status,
    pickupAddress: { line1: "1 Test Rd", city: "Mumbai", state: "Maharashtra", pinCode: "400069", lat: 19.1, lng: 72.8 },
    deliveryAddress: {
      line1: "2 Test Rd",
      city: input.city ?? "Mumbai",
      state: "Maharashtra",
      pinCode: input.pinCode ?? "400069",
      lat: 19.1,
      lng: 72.8,
    },
    items: [{ name: "Test item", sku: "SKU-1", quantity: 1, valuePaise: 100_000 }],
    weightGrams: 500,
    codAmountPaise: input.codAmountPaise,
    pricing: {
      basePaise: input.totalPaise === undefined ? 4900 : base,
      distancePaise: input.totalPaise === undefined ? 1200 : 0,
      weightSurchargePaise: 0,
      codFeePaise: 0,
      surgePaise: 0,
      taxPaise: tax,
      totalPaise: total,
    },
    riderId: input.riderId,
    timeline: [],
    createdAt,
    updatedAt,
    // Like real data: the v3 backfill and the delivery action both record the
    // delivery time, and nothing writes a delivered order afterwards.
    deliveredAt: status === "delivered" ? updatedAt : undefined,
  };
}

export function makeRider(id: string, overrides: Partial<Rider> = {}): Rider {
  return {
    id,
    name: `Rider ${id}`,
    phone: "+91 90000 00000",
    vehicleType: "bike",
    hubId: "HUB-MUM01",
    status: "available",
    currentLocation: { lat: 19.1, lng: 72.8 },
    rating: 4.5,
    deliveriesToday: 0,
    earningsToday: 0,
    ...overrides,
  };
}
