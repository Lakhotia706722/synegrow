import {
  type Merchant,
  type Order,
  type Rider,
  type RiderSummary,
  type RiderTaskView,
  ACTIVE_RIDER_STATUSES,
} from "@/lib/types";

/**
 * Order as its merchant (or an admin) receives it from the API.
 * Never includes the delivery OTP (customer-only) or the legacy single OTP.
 * The pickup OTP is for the merchant to hand to the rider, so admins don't get it either.
 */
export function toMerchantOrderView(order: Order, viewer: "merchant" | "admin"): Order {
  const view: Order = {
    id: order.id,
    awb: order.awb,
    merchantId: order.merchantId,
    serviceType: order.serviceType,
    status: order.status,
    pickupAddress: order.pickupAddress,
    deliveryAddress: order.deliveryAddress,
    items: order.items,
    weightGrams: order.weightGrams,
    dimensions: order.dimensions,
    codAmountPaise: order.codAmountPaise,
    pricing: order.pricing,
    riderId: order.riderId,
    timeline: order.timeline,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    customer: order.customer,
    promisedBy: order.promisedBy,
    pickedUpAt: order.pickedUpAt,
    deliveredAt: order.deliveredAt,
    deliveryAttempts: order.deliveryAttempts,
    proofOfDelivery: order.proofOfDelivery,
    trackingToken: order.trackingToken,
    offer: order.offer,
    version: order.version,
  };
  if (viewer === "merchant") view.pickupOtp = order.pickupOtp;
  return view;
}

/** +919876543210 → +91 98•••••210 */
export function maskPhone(phone: string): string {
  const m = /^\+91(\d{2})\d{5}(\d{3})$/.exec(phone);
  return m ? `+91 ${m[1]}•••••${m[2]}` : "Not available";
}

function stageOf(order: Order, riderId: string, now: number): RiderTaskView["stage"] | null {
  if (order.riderId === riderId) {
    if (order.status === "assigned") return "pickup";
    if (order.status === "pickedUp" || order.status === "inTransit" || order.status === "outForDelivery") return "dropoff";
    return "done";
  }
  if (
    order.status === "confirmed" &&
    order.offer?.riderId === riderId &&
    new Date(order.offer.expiresAt).getTime() > now
  ) {
    return "offer";
  }
  return null;
}

/**
 * The rider's view of a job, or null when the job is not theirs (and not a live
 * offer to them). Contains no pricing, item values, OTPs, tracking token or email.
 */
export function toRiderTaskView(
  order: Order,
  riderId: string,
  merchant: Pick<Merchant, "businessName"> | undefined,
  now: number = Date.now(),
): RiderTaskView | null {
  const stage = stageOf(order, riderId, now);
  if (!stage) return null;

  const active = stage !== "done";
  const d = order.deliveryAddress;
  return {
    orderId: order.id,
    awb: order.awb,
    status: order.status,
    serviceType: order.serviceType,
    stage,
    pickup: { businessName: merchant?.businessName ?? "Merchant", address: order.pickupAddress },
    dropoff: {
      customerName: order.customer?.name ?? "Customer",
      customerPhoneMasked: maskPhone(order.customer?.phone ?? ""),
      address: active ? d : { city: d.city, state: d.state, pinCode: d.pinCode },
    },
    itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
    weightGrams: order.weightGrams,
    codToCollectPaise: order.codAmountPaise && order.codAmountPaise > 0 ? order.codAmountPaise : undefined,
    promisedBy: order.promisedBy,
    attempts: order.deliveryAttempts?.length ?? 0,
    ...(order.status === "delivered" && order.deliveredAt ? { deliveredAt: order.deliveredAt } : {}),
    ...lastAttemptOf(order, riderId),
    offerExpiresAt: stage === "offer" ? order.offer?.expiresAt : undefined,
    version: order.version ?? 1,
    updatedAt: order.updatedAt,
  };
}

function lastAttemptOf(order: Order, riderId: string): Pick<RiderTaskView, "lastAttempt"> {
  const last = order.deliveryAttempts?.[order.deliveryAttempts.length - 1];
  if (!last) return {};
  return { lastAttempt: { at: last.at, reason: last.reason, byYou: last.riderId === riderId } };
}

/** Rider as a merchant sees it. */
export function toRiderSummary(rider: Rider): RiderSummary {
  return {
    id: rider.id,
    name: rider.name,
    vehicleType: rider.vehicleType,
    rating: rider.rating,
    status: rider.status,
  };
}

export function isActiveForRider(order: Order): boolean {
  return ACTIVE_RIDER_STATUSES.includes(order.status);
}
