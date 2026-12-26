import {
  type Merchant,
  type Order,
  type OrderStatus,
  type Rider,
  type ServiceType,
  type TrackingEvent,
  type DeliveryAttempt,
} from "@/lib/types";
import { createRng } from "../random";
import { getAllPincodes, PINCODE_MAP, HUBS } from "./geography";
import { DEMO_TRACKING_CUSTOMER, DEMO_TRACKING_PLAN_NUMBERS, seedCustomerFor } from "./customers";
import { calculatePrice } from "@/features/orders/pricing";
import { calculateDistance } from "@/features/orders/serviceability";
import { promisedByFor } from "@/features/orders/order-defaults";

const MIN = 60_000;

/**
 * Demo-day IDs contain hyphens and AWBs contain letters, which runtime IDs
 * (`newId`: letters and digits only) and AWBs (`newAwb`: digits only) never do,
 * so a real order can never take a future day's demo ID or AWB.
 */
export const DEMO_ORDER_PREFIX = "ORD-DEMO-";

export function demoOrderId(key: string, n: number): string {
  return `${DEMO_ORDER_PREFIX}${key}-${n}`;
}

/** Local calendar day as yyyymmdd. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

interface Plan {
  status: OrderStatus;
  serviceType: ServiceType;
  /** Minutes before `now` each step happened, oldest first, ending at `status`. */
  steps: { status: OrderStatus; minutesAgo: number; description: string }[];
  failure?: DeliveryAttempt["reason"];
}

const PLANS: Plan[] = [
  {
    status: "assigned", serviceType: "instant",
    steps: [
      { status: "created", minutesAgo: 14, description: "Order created" },
      { status: "confirmed", minutesAgo: 12, description: "Order confirmed" },
      { status: "assigned", minutesAgo: 9, description: "Accepted by rider" },
    ],
  },
  {
    status: "inTransit", serviceType: "instant",
    steps: [
      { status: "created", minutesAgo: 41, description: "Order created" },
      { status: "confirmed", minutesAgo: 39, description: "Order confirmed" },
      { status: "assigned", minutesAgo: 36, description: "Accepted by rider" },
      { status: "pickedUp", minutesAgo: 24, description: "Package picked up (OTP verified)" },
      { status: "inTransit", minutesAgo: 22, description: "Package in transit" },
    ],
  },
  {
    status: "outForDelivery", serviceType: "sameDay",
    steps: [
      { status: "created", minutesAgo: 150, description: "Order created" },
      { status: "confirmed", minutesAgo: 146, description: "Order confirmed" },
      { status: "assigned", minutesAgo: 120, description: "Accepted by rider" },
      { status: "pickedUp", minutesAgo: 95, description: "Package picked up (OTP verified)" },
      { status: "inTransit", minutesAgo: 90, description: "Package in transit" },
      { status: "outForDelivery", minutesAgo: 12, description: "Out for delivery" },
    ],
  },
  {
    status: "delivered", serviceType: "instant",
    steps: [
      { status: "created", minutesAgo: 210, description: "Order created" },
      { status: "confirmed", minutesAgo: 208, description: "Order confirmed" },
      { status: "assigned", minutesAgo: 205, description: "Accepted by rider" },
      { status: "pickedUp", minutesAgo: 192, description: "Package picked up (OTP verified)" },
      { status: "inTransit", minutesAgo: 190, description: "Package in transit" },
      { status: "outForDelivery", minutesAgo: 175, description: "Out for delivery" },
      { status: "delivered", minutesAgo: 166, description: "Package delivered (OTP verified)" },
    ],
  },
  {
    status: "delivered", serviceType: "sameDay",
    steps: [
      { status: "created", minutesAgo: 330, description: "Order created" },
      { status: "confirmed", minutesAgo: 325, description: "Order confirmed" },
      { status: "assigned", minutesAgo: 300, description: "Accepted by rider" },
      { status: "pickedUp", minutesAgo: 285, description: "Package picked up (OTP verified)" },
      { status: "inTransit", minutesAgo: 280, description: "Package in transit" },
      { status: "outForDelivery", minutesAgo: 250, description: "Out for delivery" },
      { status: "delivered", minutesAgo: 236, description: "Package delivered (OTP verified)" },
    ],
  },
  {
    status: "failed", serviceType: "sameDay", failure: "customer_unavailable",
    steps: [
      { status: "created", minutesAgo: 280, description: "Order created" },
      { status: "confirmed", minutesAgo: 276, description: "Order confirmed" },
      { status: "assigned", minutesAgo: 260, description: "Accepted by rider" },
      { status: "pickedUp", minutesAgo: 246, description: "Package picked up (OTP verified)" },
      { status: "inTransit", minutesAgo: 240, description: "Package in transit" },
      { status: "outForDelivery", minutesAgo: 205, description: "Out for delivery" },
      { status: "failed", minutesAgo: 190, description: "Delivery attempt 1 failed — Customer unavailable" },
    ],
  },
];

export interface DemoRiderDay {
  orders: Order[];
  events: TrackingEvent[];
  rider: Rider;
}

/**
 * Today's sample jobs for the demo rider, timed relative to `now`. Content is
 * fixed per calendar day; IDs embed the day so a day is generated only once.
 * Secrets (OTPs, tracking token) are added by the caller.
 */
export function buildDemoRiderDay(now: Date, merchant: Merchant, rider: Rider): DemoRiderDay {
  const key = dayKey(now);
  const rng = createRng(Number(key));
  const hub = HUBS.find((h) => h.id === rider.hubId);
  const city = hub?.city ?? merchant.address.city;
  const cityPins = getAllPincodes().filter((p) => PINCODE_MAP.get(p)?.city === city);
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * MIN).toISOString();

  const orders: Order[] = [];
  const events: TrackingEvent[] = [];

  PLANS.forEach((plan, i) => {
    const id = demoOrderId(key, i + 1);
    const pin = rng.pick(cityPins);
    const entry = PINCODE_MAP.get(pin)!;
    const dropHub = HUBS.find((h) => h.id === entry.hubId)!;
    const delivery = {
      line1: `${rng.int(1, 300)}, ${dropHub.name.replace(" Hub", "")} Road`,
      city: entry.city,
      state: entry.state,
      pinCode: pin,
      lat: dropHub.lat + rng.float(-0.006, 0.006),
      lng: dropHub.lng + rng.float(-0.006, 0.006),
    };
    const pickup = { ...merchant.address };
    const weightGrams = rng.int(300, 2500);
    const cod = rng.chance(0.4) ? rng.int(300, 2500) * 100 : undefined;
    const pricing = calculatePrice({
      serviceType: plan.serviceType,
      distanceKm: calculateDistance(pickup.lat, pickup.lng, delivery.lat, delivery.lng),
      weightGrams,
      codAmountPaise: cod,
    });

    const orderEvents: TrackingEvent[] = plan.steps.map((s, j) => ({
      id: `TRK-DEMO-${key}-${i + 1}-${j}`,
      orderId: id,
      status: s.status,
      timestamp: at(s.minutesAgo),
      description: s.description,
      actor: s.status === "created" || s.status === "confirmed" ? "merchant" : rider.id,
      reason: s.status === "failed" ? plan.failure : undefined,
    }));
    events.push(...orderEvents);

    const first = plan.steps[0]!;
    const last = plan.steps[plan.steps.length - 1]!;
    const stepAt = (status: OrderStatus) => orderEvents.find((e) => e.status === status)?.timestamp;
    const createdAt = at(first.minutesAgo);

    orders.push({
      id,
      awb: `SYNDEMO${key}${i + 1}`,
      merchantId: merchant.id,
      serviceType: plan.serviceType,
      status: plan.status,
      pickupAddress: pickup,
      deliveryAddress: delivery,
      customer: DEMO_TRACKING_PLAN_NUMBERS.includes(i + 1) ? { ...DEMO_TRACKING_CUSTOMER } : seedCustomerFor(id),
      items: [{ name: rng.pick(["Herbal Face Wash", "Aloe Gel", "Vitamin C Serum", "Lip Balm Duo"]), sku: `SKU-D${i + 1}`, quantity: rng.int(1, 3), valuePaise: rng.int(300, 1500) * 100 }],
      weightGrams,
      codAmountPaise: cod,
      pricing,
      riderId: rider.id,
      timeline: orderEvents.map((e) => e.id),
      createdAt,
      updatedAt: at(last.minutesAgo),
      promisedBy: promisedByFor({ createdAt, serviceType: plan.serviceType }),
      pickedUpAt: stepAt("pickedUp"),
      deliveredAt: stepAt("delivered"),
      proofOfDelivery: plan.status === "delivered" ? { method: "otp", at: stepAt("delivered")!, riderId: rider.id } : undefined,
      deliveryAttempts: plan.failure
        ? [{ attempt: 1, at: stepAt("failed")!, reason: plan.failure, riderId: rider.id }]
        : [],
      version: 1,
    });
  });

  const active = orders.filter((o) => ["assigned", "pickedUp", "inTransit", "outForDelivery"].includes(o.status)).length;
  return {
    orders,
    events,
    rider: { ...rider, status: active > 0 ? "busy" : rider.status === "offline" ? "available" : rider.status },
  };
}
