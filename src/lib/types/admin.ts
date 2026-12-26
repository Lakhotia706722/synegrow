import { type OrderStatus } from "./order";
import { type ServiceType } from "./service";
import { type SlaEvaluation } from "./tracking-insights";
import { type DeliveryPerformance, type GeographicBreakdown, type MerchantKPIs } from "./analytics";
import { type RiderStatus, type VehicleType } from "./rider";
import { type MerchantPlan, type MerchantStatus } from "./merchant";
import { type GeoPoint } from "./address";

// ── Exception queue ──────────────────────────────────────────────────────────

export type ExceptionKind =
  | "max_attempts"
  | "failed_attempt"
  | "sla_breached"
  | "sla_at_risk"
  | "offer_expired"
  | "unassigned"
  | "customer_report"
  | "rto";

export type ExceptionSeverity = "critical" | "high" | "medium" | "low";

export interface ExceptionItem {
  orderId: string;
  awb: string;
  merchantId: string;
  merchantName: string;
  city: string;
  serviceType: ServiceType;
  status: OrderStatus;
  version: number;
  /** The most severe signal on this order. */
  kind: ExceptionKind;
  /** Every signal on this order, most severe first. */
  kinds: ExceptionKind[];
  severity: ExceptionSeverity;
  title: string;
  detail: string;
  /** When the problem started, for sorting by age. */
  since: string;
  attempts: number;
  riderId?: string;
  sla: SlaEvaluation;
  acknowledged: boolean;
  escalated: boolean;
  escalationNote?: string;
}

// ── Overview ─────────────────────────────────────────────────────────────────

export interface AdminOverview {
  kpis: MerchantKPIs;
  performance: DeliveryPerformance;
  geography: GeographicBreakdown;
  activeOrders: number;
  atRiskOrders: number;
  breachedOrders: number;
  openExceptions: number;
  merchants: { total: number; active: number };
  riders: { total: number; available: number; busy: number; offline: number };
  hubs: { total: number; cities: number };
  generatedAt: string;
}

// ── Live map ─────────────────────────────────────────────────────────────────

export interface LiveRiderPoint {
  id: string;
  name: string;
  status: RiderStatus;
  vehicleType: VehicleType;
  hubId: string;
  city: string;
  location: GeoPoint;
  /** Missing for seeded positions that were never reported live. */
  locationUpdatedAt?: string;
  activeJobs: number;
}

export interface LiveOrderPoint {
  orderId: string;
  awb: string;
  status: OrderStatus;
  serviceType: ServiceType;
  city: string;
  /** "pickup" until collected, then "dropoff". */
  leg: "pickup" | "dropoff";
  location: GeoPoint;
  riderId?: string;
}

export interface LiveHubPoint {
  id: string;
  name: string;
  city: string;
  location: GeoPoint;
}

export interface AdminLiveSnapshot {
  riders: LiveRiderPoint[];
  orders: LiveOrderPoint[];
  hubs: LiveHubPoint[];
  generatedAt: string;
}

// ── Activity ─────────────────────────────────────────────────────────────────

export interface ActivityItem {
  id: string;
  at: string;
  /** "audit": an admin, rider-offer or system action. "event": a shipment status change. */
  source: "audit" | "event";
  action: string;
  label: string;
  actor: string;
  actorRole: string;
  entityType: "order" | "rider";
  entityId: string;
  awb?: string;
  summary: string;
  reason?: string;
}

// ── Management lists ─────────────────────────────────────────────────────────

export interface AdminRiderRow {
  id: string;
  name: string;
  /** Masked, e.g. "+91 98•••••210". */
  phone: string;
  vehicleType: VehicleType;
  hubId: string;
  hubName: string;
  city: string;
  status: RiderStatus;
  rating: number;
  activeJobs: number;
  pendingOffers: number;
  assignedCount: number;
  deliveredCount: number;
  failedCount: number;
  successRate: number;
  avgMinutes: number;
  deliveriesToday: number;
  locationUpdatedAt?: string;
}

export interface AdminMerchantRow {
  id: string;
  businessName: string;
  contactName: string;
  category: string;
  city: string;
  plan: MerchantPlan;
  status: MerchantStatus;
  createdAt: string;
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  deliverySuccessRate: number;
  onTimeRate: number;
  bookedChargesPaise: number;
  openExceptions: number;
}

export interface AdminHubRow {
  id: string;
  name: string;
  city: string;
  address: string;
  capacity: number;
  riders: { total: number; available: number; busy: number; offline: number };
  activeShipments: number;
  totalOrders: number;
  deliveredOrders: number;
  successRate: number;
}

// ── Order insights (merchant and admin detail pages) ─────────────────────────

export interface OrderInsights {
  orderId: string;
  version: number;
  timeline: import("./tracking-insights").TimelineEntry[];
  eta: import("./tracking-insights").EtaResult;
  sla: SlaEvaluation;
  attempts: Array<{ attempt: number; at: string; reason: string; note?: string }>;
  maxAttempts: number;
  /** The assigned rider, as merchants and admins may see them. */
  rider?: {
    id: string;
    name: string;
    vehicleType: VehicleType;
    rating: number;
    /** Masked for merchants; masked for admins too (full numbers stay in rider management). */
    phone: string;
    status: RiderStatus;
    /** Only while the order is with the rider and the position was reported live. */
    location?: GeoPoint;
    locationUpdatedAt?: string;
  };
  offer?: {
    state: "pending" | "expired" | "closed";
    expiresAt: string;
    passedCount: number;
    /** Admins only: who holds the offer. */
    riderId?: string;
    riderName?: string;
  };
  /** Path of the public tracking page, e.g. /track/3fa…; missing on records without a token. */
  trackingPath?: string;
  ops?: { acknowledgedAt?: string; escalatedAt?: string; escalationNote?: string };
}
