import { type Address } from "./address";
import { type ServiceType } from "./service";
import { type PriceBreakdown } from "./pricing";

export const ORDER_STATUSES = [
  "created",
  "confirmed",
  "assigned",
  "pickedUp",
  "inTransit",
  "outForDelivery",
  "delivered",
  "cancelled",
  "rto",
  "failed",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Statuses in which a rider is holding or travelling to the parcel. */
export const ACTIVE_RIDER_STATUSES: readonly OrderStatus[] = [
  "assigned",
  "pickedUp",
  "inTransit",
  "outForDelivery",
];

export interface OrderItem {
  name: string;
  sku: string;
  quantity: number;
  valuePaise: number;
}

export interface OrderDimensions {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export interface OrderCustomer {
  name: string;
  /** E.164 Indian mobile (+91XXXXXXXXXX). Empty for orders created before customers were recorded. */
  phone: string;
  email?: string;
}

export const FAILURE_REASONS = [
  "customer_unavailable",
  "address_issue",
  "customer_refused",
  "cod_not_ready",
  "unsafe_location",
  "other",
] as const;

export type FailureReason = (typeof FAILURE_REASONS)[number];

export const FAILURE_REASON_LABELS: Record<FailureReason, string> = {
  customer_unavailable: "Customer unavailable",
  address_issue: "Address issue",
  customer_refused: "Customer refused",
  cod_not_ready: "COD amount not ready",
  unsafe_location: "Unsafe location",
  other: "Other",
};

/** Maximum failed delivery attempts before only return-to-origin is allowed (admin can override). */
export const MAX_DELIVERY_ATTEMPTS = 3;

export interface DeliveryAttempt {
  attempt: number;
  at: string;
  reason: FailureReason;
  note?: string;
  riderId?: string;
}

export interface ProofOfDelivery {
  method: "otp";
  at: string;
  riderId: string;
}

/** A pending job offer to one rider. The order stays `confirmed` until it is accepted. */
export interface RiderOffer {
  riderId: string;
  offeredAt: string;
  expiresAt: string;
  /** Riders who declined or let an offer for this order expire; never re-offered. */
  passedBy: string[];
}

/** Offer window for a rider to accept a job. */
export const OFFER_TTL_MS = 30_000;

/** Operations flags set by admins from the exception queue. They never change the shipment status. */
export interface OrderOpsFlags {
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  escalatedAt?: string;
  escalatedBy?: string;
  escalationNote?: string;
}

export interface Order {
  id: string;
  awb: string;
  merchantId: string;
  serviceType: ServiceType;
  status: OrderStatus;
  pickupAddress: Address;
  deliveryAddress: Address;
  items: OrderItem[];
  weightGrams: number;
  dimensions?: OrderDimensions;
  codAmountPaise?: number;
  pricing: PriceBreakdown;
  riderId?: string;
  /** @deprecated Single OTP from before Phase 7; replaced by pickupOtp / deliveryOtp. Never exposed. */
  otp?: string;
  timeline: string[];
  createdAt: string;
  updatedAt: string;

  // Phase 7 fields. Optional so records written before schema v3 still type-check;
  // the v3 backfill and order creation always populate them.
  customer?: OrderCustomer;
  /** When delivery was promised, from the service's estimated minutes. */
  promisedBy?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  deliveryAttempts?: DeliveryAttempt[];
  proofOfDelivery?: ProofOfDelivery;
  /** Unguessable public tracking identifier (128-bit). */
  trackingToken?: string;
  pickupOtp?: string;
  deliveryOtp?: string;
  offer?: RiderOffer;
  ops?: OrderOpsFlags;
  /** Optimistic-concurrency version; incremented on every write through the actions API. */
  version?: number;
}
