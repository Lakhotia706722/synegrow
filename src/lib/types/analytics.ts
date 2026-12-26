import { type ServiceType } from "./service";
import { type OrderStatus } from "./order";

export interface AnalyticsSummary {
  totalOrders: number;
  deliveredOrders: number;
  avgDeliveryMinutes: number;
  onTimeRate: number;
  /** All booked shipping charges incl. GST (Phase 6 `bookedChargesPaise`); the name is historical. */
  revenueTodayPaise: number;
  activeRiders: number;
  /** Delivered ÷ resolved deliveries, 0–100, same as the analytics KPI. */
  deliverySuccessRate: number;
  /** Delivered + failed + returned: the base of `deliverySuccessRate`. */
  resolvedDeliveries: number;
}

export interface TimeSeriesPoint {
  timestamp: string;
  value: number;
  label?: string;
}

/** changePercent is null when the previous value is 0 (no meaningful baseline). */
export interface ComparisonDelta {
  current: number;
  previous: number;
  changePercent: number | null;
}

/**
 * Metric definitions (all rates are percentages 0–100):
 * - resolvedDeliveries: orders that reached a delivery outcome (delivered + failed + rto)
 * - deliverySuccessRate: delivered / resolvedDeliveries
 * - onTimeRate: delivered within the service's estimated minutes / delivered
 * - bookedChargesPaise: shipping charges incl. GST on non-cancelled orders
 * - avgChargePaise: bookedChargesPaise / non-cancelled orders
 * - cancellationRate: cancelled / totalOrders
 * - rtoRate: rto / resolvedDeliveries
 */
export interface MerchantKPIs {
  totalOrders: number;
  resolvedDeliveries: number;
  deliveredOrders: number;
  pendingOrders: number;
  failedOrders: number;
  cancelledOrders: number;
  rtoOrders: number;
  deliverySuccessRate: number;
  avgDeliveryMinutes: number;
  onTimeRate: number;
  bookedChargesPaise: number;
  avgChargePaise: number;
  cancellationRate: number;
  rtoRate: number;
  statusBreakdown: StatusCount[];
  comparisons?: {
    totalOrders: ComparisonDelta;
    deliveredOrders: ComparisonDelta;
    deliverySuccessRate: ComparisonDelta;
    avgDeliveryMinutes: ComparisonDelta;
    onTimeRate: ComparisonDelta;
    bookedChargesPaise: ComparisonDelta;
    avgChargePaise: ComparisonDelta;
  };
}

export interface ServicePerformance {
  serviceType: ServiceType;
  count: number;
  resolvedCount: number;
  deliveredCount: number;
  avgMinutes: number;
  successRate: number;
  onTimeRate: number;
}

export interface StatusTrendPoint {
  timestamp: string;
  delivered: number;
  failed: number;
  cancelled: number;
  rto: number;
}

export interface DeliveryPerformance {
  deliveredCount: number;
  onTimeCount: number;
  delayedCount: number;
  successRate: number;
  failureRate: number;
  cancellationRate: number;
  rtoRate: number;
  avgDeliveryMinutes: number;
  byServiceType: ServicePerformance[];
  statusTrend: StatusTrendPoint[];
}

/**
 * Booked charges are what Synegrow bills the merchant for shipping.
 * COD amounts are the goods value collected from end customers on the merchant's
 * behalf — they are never added to booked charges.
 */
export interface RevenueBreakdown {
  billableOrders: number;
  bookedChargesPaise: number;
  taxableValuePaise: number;
  gstPaise: number;
  avgChargePaise: number;
  byServiceType: Array<{
    serviceType: ServiceType;
    count: number;
    chargesPaise: number;
    avgChargePaise: number;
  }>;
  paymentMode: {
    codCount: number;
    prepaidCount: number;
    codChargesPaise: number;
    prepaidChargesPaise: number;
  };
  codCollection: {
    bookedPaise: number;
    collectedPaise: number;
    pendingPaise: number;
    notCollectedPaise: number;
  };
  pricingComponents: {
    basePaise: number;
    distancePaise: number;
    weightSurchargePaise: number;
    codFeePaise: number;
    surgePaise: number;
    taxPaise: number;
  };
  pricingByService: Array<{
    serviceType: ServiceType;
    basePaise: number;
    distancePaise: number;
    weightSurchargePaise: number;
    codFeePaise: number;
    surgePaise: number;
    taxPaise: number;
  }>;
}

export interface CityMetrics {
  city: string;
  orderCount: number;
  resolvedCount: number;
  deliveredCount: number;
  avgMinutes: number;
  chargesPaise: number;
  successRate: number;
}

export interface HubMetrics {
  hubId: string;
  hubName: string;
  city: string;
  orderCount: number;
  resolvedCount: number;
  deliveredCount: number;
  avgMinutes: number;
  successRate: number;
}

export interface PincodeMetrics {
  pinCode: string;
  city: string;
  orderCount: number;
  deliveredCount: number;
}

export interface GeographicBreakdown {
  byCity: CityMetrics[];
  byHub: HubMetrics[];
  topPincodes: PincodeMetrics[];
}

export interface TimeSeriesData {
  granularity: "day" | "week";
  orderVolume: TimeSeriesPoint[];
  charges: TimeSeriesPoint[];
  deliveries: TimeSeriesPoint[];
}

export interface StatusCount {
  status: OrderStatus;
  count: number;
}

export interface RiderPerformance {
  riderId: string;
  name: string;
  vehicleType: string;
  assignedCount: number;
  deliveredCount: number;
  avgMinutes: number;
  failedCount: number;
  successRate: number;
}

export interface RiderMetrics {
  totalAssignedRiders: number;
  avgDeliveriesPerRider: number;
  avgDeliveryMinutes: number;
  topPerformer: RiderPerformance | null;
  byRider: RiderPerformance[];
  utilization: {
    available: number;
    busy: number;
    offline: number;
  };
}

export type DatePreset = "today" | "7d" | "30d" | "90d" | "12m" | "custom";

export interface AnalyticsFilters {
  dateFrom?: string;
  dateTo?: string;
  preset?: DatePreset;
  city?: string;
  serviceType?: ServiceType;
  compare?: boolean;
}
