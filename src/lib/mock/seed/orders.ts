import {
  type Order,
  type OrderStatus,
  type OrderItem,
  type TrackingEvent,
  type ServiceType,
  type PriceBreakdown,
} from "@/lib/types";
import { type SeededRng } from "../random";
import { generateId, generateAwb } from "../id";
import { seedCustomerFor } from "./customers";
import { HUBS, PINCODE_MAP, getAllPincodes } from "./geography";
import { type Merchant } from "@/lib/types";
import { type Rider } from "@/lib/types";

const ITEM_NAMES = [
  "Organic Face Cream", "Cotton T-Shirt", "Wireless Earbuds", "Green Tea Box",
  "Yoga Mat", "LED Desk Lamp", "Protein Powder", "Silk Scarf",
  "Phone Case", "Ceramic Mug Set", "Essential Oil Kit", "Running Shoes",
  "Laptop Stand", "Hand Sanitizer Pack", "Artisan Candle", "Bamboo Toothbrush Set",
  "Notebook Journal", "Stainless Water Bottle", "Herbal Shampoo", "Fitness Band",
];

const STATUS_WEIGHTS: { value: OrderStatus; weight: number }[] = [
  { value: "delivered", weight: 30 },
  { value: "inTransit", weight: 20 },
  { value: "outForDelivery", weight: 15 },
  { value: "assigned", weight: 10 },
  { value: "created", weight: 5 },
  { value: "confirmed", weight: 5 },
  { value: "cancelled", weight: 5 },
  { value: "rto", weight: 3 },
  { value: "failed", weight: 2 },
  { value: "pickedUp", weight: 5 },
];

const SERVICE_WEIGHTS: { value: ServiceType; weight: number }[] = [
  { value: "instant", weight: 30 },
  { value: "sameDay", weight: 35 },
  { value: "nextDay", weight: 25 },
  { value: "onDemand", weight: 10 },
];

function makeItems(rng: SeededRng): OrderItem[] {
  const count = rng.int(1, 3);
  const items: OrderItem[] = [];
  for (let i = 0; i < count; i++) {
    items.push({
      name: rng.pick(ITEM_NAMES),
      sku: `SKU-${rng.int(10000, 99999)}`,
      quantity: rng.int(1, 5),
      valuePaise: rng.int(200, 5000) * 100,
    });
  }
  return items;
}

function makePricing(rng: SeededRng, serviceType: ServiceType): PriceBreakdown {
  const baseMap = { instant: 4900, sameDay: 3900, nextDay: 2900, onDemand: 5900 };
  const base = baseMap[serviceType];
  const distance = rng.int(500, 3000);
  const weight = rng.int(0, 1500);
  const cod = rng.chance(0.3) ? rng.int(1000, 5000) : 0;
  const surge = 0;
  const subtotal = base + distance + weight + surge;
  const tax = Math.round(subtotal * 0.18);
  return {
    basePaise: base,
    distancePaise: distance,
    weightSurchargePaise: weight,
    codFeePaise: cod,
    surgePaise: surge,
    taxPaise: tax,
    totalPaise: subtotal + tax + cod,
  };
}

function statusReachedStep(status: OrderStatus): number {
  const steps: OrderStatus[] = [
    "created", "confirmed", "assigned", "pickedUp",
    "inTransit", "outForDelivery", "delivered",
  ];
  const idx = steps.indexOf(status);
  if (idx >= 0) return idx;
  if (status === "cancelled") return 1;
  if (status === "failed") return 6;
  if (status === "rto") return 7;
  return 0;
}

function buildTimeline(
  rng: SeededRng,
  orderId: string,
  targetStatus: OrderStatus,
  baseTime: Date,
): TrackingEvent[] {
  const events: TrackingEvent[] = [];
  const steps: { status: OrderStatus; desc: string }[] = [
    { status: "created", desc: "Order created" },
    { status: "confirmed", desc: "Order confirmed" },
    { status: "assigned", desc: "Rider assigned" },
    { status: "pickedUp", desc: "Package picked up" },
    { status: "inTransit", desc: "Package in transit" },
    { status: "outForDelivery", desc: "Out for delivery" },
    { status: "delivered", desc: "Package delivered" },
  ];

  const target = statusReachedStep(targetStatus);
  let time = new Date(baseTime);

  for (let i = 0; i <= Math.min(target, steps.length - 1); i++) {
    const step = steps[i]!;
    events.push({
      id: generateId(rng, "TRK"),
      orderId,
      status: step.status,
      timestamp: time.toISOString(),
      description: step.desc,
    });
    time = new Date(time.getTime() + rng.int(5, 60) * 60 * 1000);
  }

  if (targetStatus === "cancelled") {
    events.push({
      id: generateId(rng, "TRK"),
      orderId,
      status: "cancelled",
      timestamp: time.toISOString(),
      description: "Order cancelled",
    });
  } else if (targetStatus === "failed") {
    events.push({
      id: generateId(rng, "TRK"),
      orderId,
      status: "failed",
      timestamp: time.toISOString(),
      description: "Delivery attempt failed — customer unavailable",
    });
  } else if (targetStatus === "rto") {
    events.push({
      id: generateId(rng, "TRK"),
      orderId,
      status: "failed",
      timestamp: time.toISOString(),
      description: "Delivery attempt failed",
    });
    time = new Date(time.getTime() + rng.int(30, 120) * 60 * 1000);
    events.push({
      id: generateId(rng, "TRK"),
      orderId,
      status: "rto",
      timestamp: time.toISOString(),
      description: "Return to origin initiated",
    });
  }

  return events;
}

export function generateOrders(
  rng: SeededRng,
  merchants: Merchant[],
  riders: Rider[],
  count = 200,
): { orders: Order[]; trackingEvents: TrackingEvent[] } {
  const orders: Order[] = [];
  const allEvents: TrackingEvent[] = [];
  const pincodes = getAllPincodes();
  const busyRiders = riders.filter((r) => r.status === "busy" || r.status === "available");

  for (let i = 0; i < count; i++) {
    const merchant = rng.pick(merchants);
    const serviceType = rng.weighted(SERVICE_WEIGHTS);
    const status = rng.weighted(STATUS_WEIGHTS);

    const pickupPincode = merchant.address.pinCode;
    const pickupEntry = PINCODE_MAP.get(pickupPincode)!;
    const pickupHub = HUBS.find((h) => h.id === pickupEntry.hubId)!;

    // For instant/sameDay/onDemand, pick delivery in same city; for nextDay, any city
    let deliveryPincode: string;
    if (serviceType === "nextDay") {
      deliveryPincode = rng.pick(pincodes);
    } else {
      const sameCityPincodes = pincodes.filter(
        (pc) => PINCODE_MAP.get(pc)?.city === merchant.address.city,
      );
      deliveryPincode = rng.pick(sameCityPincodes.length > 0 ? sameCityPincodes : pincodes);
    }

    const deliveryEntry = PINCODE_MAP.get(deliveryPincode)!;
    const deliveryHub = HUBS.find((h) => h.id === deliveryEntry.hubId)!;

    const orderId = generateId(rng, "ORD");
    const awb = generateAwb(rng);
    const baseTime = new Date(
      2026, rng.int(0, 11), rng.int(1, 28),
      rng.int(6, 22), rng.int(0, 59),
    );

    const timeline = buildTimeline(rng, orderId, status, baseTime);
    allEvents.push(...timeline);

    const needsRider = ["assigned", "pickedUp", "inTransit", "outForDelivery", "delivered", "failed", "rto"].includes(status);
    const riderId = needsRider && busyRiders.length > 0 ? rng.pick(busyRiders).id : undefined;

    orders.push({
      id: orderId,
      awb,
      merchantId: merchant.id,
      serviceType,
      status,
      pickupAddress: {
        ...merchant.address,
        lat: pickupHub.lat + rng.float(-0.005, 0.005),
        lng: pickupHub.lng + rng.float(-0.005, 0.005),
      },
      deliveryAddress: {
        line1: `${rng.int(1, 999)}, ${deliveryHub.name.replace(" Hub", "")}`,
        city: deliveryEntry.city,
        state: deliveryEntry.state,
        pinCode: deliveryPincode,
        lat: deliveryHub.lat + rng.float(-0.01, 0.01),
        lng: deliveryHub.lng + rng.float(-0.01, 0.01),
      },
      // Derived from the ID with its own RNG so the seed sequence (and every other field) is unchanged.
      customer: seedCustomerFor(orderId),
      items: makeItems(rng),
      weightGrams: rng.int(100, 5000),
      codAmountPaise: rng.chance(0.3) ? rng.int(500, 10000) * 100 : undefined,
      pricing: makePricing(rng, serviceType),
      riderId,
      otp: needsRider ? String(rng.int(1000, 9999)) : undefined,
      timeline: timeline.map((e) => e.id),
      createdAt: timeline[0]?.timestamp ?? baseTime.toISOString(),
      updatedAt: timeline[timeline.length - 1]?.timestamp ?? baseTime.toISOString(),
    });
  }

  return { orders, trackingEvents: allEvents };
}
