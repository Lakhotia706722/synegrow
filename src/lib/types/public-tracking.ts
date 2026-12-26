import { type GeoPoint } from "./address";
import { type OrderStatus } from "./order";
import { type ServiceType } from "./service";
import { type VehicleType } from "./rider";
import { type EtaKind, type EtaStage, type SlaState, type TimelineEntry } from "./tracking-insights";

/**
 * What anyone holding a tracking link may see. Built field by field by
 * `toPublicTrackingView()` (never by deleting fields from an order), so a new
 * order field can't leak here by accident.
 *
 * Deliberately absent: order, merchant, rider and event IDs; phone numbers and
 * emails; the street address; item values, COD and pricing; OTPs; internal events.
 */

/** Where the shipment is, in customer terms. Not one-to-one with OrderStatus. */
export type PublicStage =
  | "placed"
  | "confirmed"
  | "pickup_scheduled"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "reattempt_out_for_delivery"
  | "attempt_failed"
  | "delivered"
  | "returned"
  | "cancelled";

export type PublicNotice =
  | "pickup_delayed"
  | "delivery_delayed"
  | "delivered_late"
  | "attempt_failed"
  | "reattempt_scheduled"
  | "max_attempts_reached"
  | "returned"
  | "cancelled";

export interface PublicEta {
  kind: EtaKind;
  arrivalAt?: string;
  stage?: EtaStage;
  confidence?: "high" | "medium" | "low";
  /** Always true: Release 1 estimates come from simulated movement. */
  simulated: true;
}

export interface PublicRiderLocation {
  /** Live position; only while out for delivery, and only when recently reported. */
  position: GeoPoint;
  updatedAt: string;
  /** Older than the freshness window: shown, but flagged as possibly out of date. */
  stale: boolean;
}

export interface PublicTrackingView {
  /** Printed on the shipping label; the customer-facing reference. */
  awb: string;
  status: OrderStatus;
  stage: PublicStage;
  serviceType: ServiceType;
  orderedAt: string;
  promisedBy?: string;
  deliveredAt?: string;
  merchantName: string;
  recipientFirstName?: string;
  /** Area, city and a part-masked PIN code. Never the street address. */
  destination: { area?: string; city: string; pinCode: string };
  timeline: TimelineEntry[];
  attempts: { failed: number; max: number };
  notices: PublicNotice[];
  /** First name and vehicle, from rider assignment until delivery. */
  rider?: { firstName: string; vehicleType: VehicleType };
  map: {
    /** Rounded to about 1 km. Shown until the package is picked up. */
    pickupArea?: GeoPoint;
    /** Rounded to about 1 km. */
    destinationArea?: GeoPoint;
    rider?: PublicRiderLocation;
    /** Share of the pickup → destination distance covered, when a live position allows it. */
    routeProgress?: number;
    /** Why there is no rider position while out for delivery. */
    riderLocationUnavailable?: boolean;
  };
  eta: PublicEta;
  sla: { state: SlaState; deadline?: string; minutesLate?: number };
  /** Whether the delivery code can be revealed now (after the customer verifies their number). */
  deliveryCodeAvailable: boolean;
  lastUpdatedAt: string;
  /** Tracking links stop working 30 days after delivery, return or cancellation. */
  linkExpiresAt?: string;
}

/** One shipment in the list shown after a verified mobile-number lookup. */
export interface PublicShipmentSummary {
  token: string;
  awb: string;
  merchantName: string;
  status: OrderStatus;
  stage: PublicStage;
  serviceType: ServiceType;
  orderedAt: string;
  city: string;
}

export type OtpPurpose = "lookup" | "delivery_code";

export interface OtpChallenge {
  challengeId: string;
  /** e.g. "+91 ••••• ••234". */
  maskedPhone: string;
  expiresAt: string;
  /** A new code can't be requested before this. */
  resendAfter: string;
}

export interface DeliveryCodeSession {
  sessionToken: string;
  expiresAt: string;
}

export interface DeliveryCodeReveal {
  code: string;
  /** The verified session ends here; the code then has to be requested again. */
  visibleUntil: string;
}

export interface ProblemReportReceipt {
  reference: string;
  receivedAt: string;
  /** True when this report was already received (same request, or same issue reported recently). */
  duplicate: boolean;
}

/** What a passed code unlocks. */
export type OtpVerifyResult =
  | { purpose: "lookup"; shipments: PublicShipmentSummary[] }
  | { purpose: "delivery_code"; session: DeliveryCodeSession };
