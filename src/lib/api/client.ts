import {
  type ApiResponse,
  type ApiError,
  type ApiResult,
  type PaginatedResponse,
  type PaginationParams,
  type Order,
  type Merchant,
  type Rider,
  type Hub,
  type Notification,
  type TrackingEvent,
  type AnalyticsSummary,
  type MerchantKPIs,
  type DeliveryPerformance,
  type RevenueBreakdown,
  type GeographicBreakdown,
  type TimeSeriesData,
  type RiderMetrics,
  type ServiceType,
  type PricingResponse,
  type GeoPoint,
  type AuthSession,
  type User,
  type AuditEntry,
  type RiderSummary,
  type RiderTaskView,
  type PublicTrackingView,
  type OtpChallenge,
  type OtpVerifyResult,
  type DeliveryCodeReveal,
  type ProblemReportReceipt,
  type AdminOverview,
  type AdminLiveSnapshot,
  type ExceptionItem,
  type ActivityItem,
  type AdminRiderRow,
  type AdminMerchantRow,
  type AdminHubRow,
  type OrderInsights,
} from "@/lib/types";
import { type CreateOrderInput } from "@/lib/validations/order";
import { type OrderAction } from "@/lib/validations/order-action";
import { type MerchantProfileUpdate } from "@/lib/validations/merchant";
import { readSessionToken } from "./session";
import { type SignupInput } from "@/lib/validations/auth";
import {
  type AwbLookupInput,
  type OtpRequestInput,
  type OtpVerifyInput,
  type ProblemReportInput,
} from "@/lib/validations/tracking";
import { startMockApi } from "@/lib/mock/setup";

class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function request<T>(
  path: string,
  options?: RequestInit,
  /** Public customer endpoints: never send a staff session, even if one exists in this browser. */
  { anonymous = false }: { anonymous?: boolean } = {},
): Promise<T> {
  // Release 1 has no backend: make sure the simulated one is running first.
  await startMockApi();
  const headers = new Headers(options?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = readSessionToken();
  if (token && !anonymous && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(path, { ...options, headers });

  const body = (await res.json()) as ApiResult<T>;

  if (!body.success) {
    const err = body as ApiError;
    throw new ApiClientError(
      err.error.code,
      err.error.message,
      res.status,
      err.error.details,
    );
  }

  return (body as ApiResponse<T>).data;
}

function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string | number | boolean] => entry[1] !== undefined,
  );
  if (entries.length === 0) return "";
  return "?" + new URLSearchParams(
    entries.map(([k, v]) => [k, String(v)]),
  ).toString();
}

export interface OrderFilters extends PaginationParams {
  status?: string;
  merchantId?: string;
  serviceType?: ServiceType;
  search?: string;
  city?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface ServiceabilityRequest {
  pickupPincode: string;
  deliveryPincode: string;
  serviceType: ServiceType;
}

export interface ServiceabilityResponse {
  serviceable: boolean;
  serviceType: ServiceType;
  reason?: string;
}

export interface PricingRequestInput {
  serviceType: ServiceType;
  distanceKm: number;
  weightGrams: number;
  codAmountPaise?: number;
  surgeMultiplier?: number;
}

export interface AnalyticsQueryParams {
  merchantId: string;
  dateFrom?: string;
  dateTo?: string;
  city?: string;
  serviceType?: ServiceType;
  compare?: boolean;
}

export const api = {
  orders: {
    list: (filters?: OrderFilters) =>
      request<PaginatedResponse<Order>>(`/api/orders${queryString({ ...filters })}`),
    get: (id: string) =>
      request<Order>(`/api/orders/${id}`),
    create: (input: CreateOrderInput) =>
      request<Order>("/api/orders", { method: "POST", body: JSON.stringify(input) }),
    /** Every lifecycle change. Fails with STALE_VERSION (409) if the order changed since `expectedVersion`. */
    act: (id: string, action: OrderAction) =>
      request<Order>(`/api/orders/${id}/actions`, { method: "POST", body: JSON.stringify(action) }),
    getTracking: (idOrAwb: string) =>
      request<TrackingEvent[]>(`/api/orders/${idOrAwb}/tracking`),
    /** Staff timeline, ETA, SLA, attempts, rider and offer state for the detail pages. */
    insights: (id: string) =>
      request<OrderInsights>(`/api/orders/${id}/insights`),
    checkServiceability: (input: ServiceabilityRequest) =>
      request<ServiceabilityResponse>("/api/serviceability", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    calculatePrice: (input: PricingRequestInput) =>
      request<PricingResponse>("/api/pricing", {
        method: "POST",
        body: JSON.stringify(input),
      }),
  },

  merchants: {
    list: () => request<Merchant[]>("/api/merchants"),
    get: (id: string) => request<Merchant>(`/api/merchants/${id}`),
    update: (id: string, data: MerchantProfileUpdate) =>
      request<Merchant>(`/api/merchants/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },

  riders: {
    /** Admin only. */
    list: (hubId?: string) =>
      request<Rider[]>(`/api/riders${queryString({ hubId })}`),
    /** Admins get the full record; merchants a summary of a rider on one of their orders. */
    get: (id: string) => request<Rider | RiderSummary>(`/api/riders/${id}`),
    setAvailability: (id: string, status: "available" | "offline", reason?: string) =>
      request<Rider>(`/api/riders/${id}/availability`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason }),
      }),
    updateLocation: (id: string, location: GeoPoint) =>
      request<Rider>(`/api/riders/${id}/location`, {
        method: "PATCH",
        body: JSON.stringify({ location }),
      }),
  },

  /** The signed-in rider's own profile and jobs. */
  rider: {
    me: () => request<Rider>("/api/rider/me"),
    tasks: () => request<RiderTaskView[]>("/api/rider/tasks"),
    task: (orderId: string) => request<RiderTaskView>(`/api/rider/tasks/${orderId}`),
    act: (orderId: string, action: OrderAction) =>
      request<{ id: string; status: Order["status"]; version: number }>(`/api/orders/${orderId}/actions`, {
        method: "POST",
        body: JSON.stringify(action),
      }),
  },

  admin: {
    audit: (params?: { entityId?: string; limit?: number }) =>
      request<AuditEntry[]>(`/api/admin/audit${queryString(params ?? {})}`),
    overview: (params?: { dateFrom?: string; dateTo?: string; city?: string; serviceType?: ServiceType }) =>
      request<AdminOverview>(`/api/admin/overview${queryString(params ?? {})}`),
    live: (params?: { city?: string }) =>
      request<AdminLiveSnapshot>(`/api/admin/live${queryString(params ?? {})}`),
    exceptions: () => request<ExceptionItem[]>("/api/admin/exceptions"),
    activity: (params?: { entityId?: string; source?: "audit" | "event"; limit?: number }) =>
      request<ActivityItem[]>(`/api/admin/activity${queryString(params ?? {})}`),
    riders: () => request<AdminRiderRow[]>("/api/admin/riders"),
    merchants: () => request<AdminMerchantRow[]>("/api/admin/merchants"),
    hubs: () => request<AdminHubRow[]>("/api/admin/hubs"),
  },

  notifications: {
    list: (params?: { unreadOnly?: boolean; limit?: number; offset?: number }) =>
      request<Notification[]>(`/api/notifications${queryString(params ?? {})}`),
    markRead: (id: string) =>
      request<Notification>(`/api/notifications/${id}`, { method: "PATCH" }),
  },

  analytics: {
    summary: (params?: { merchantId?: string }) =>
      request<AnalyticsSummary>(`/api/analytics/summary${queryString(params ?? {})}`),
    kpis: (params: AnalyticsQueryParams) =>
      request<MerchantKPIs>(`/api/analytics/kpis${queryString({ ...params })}`),
    deliveryPerformance: (params: AnalyticsQueryParams) =>
      request<DeliveryPerformance>(`/api/analytics/delivery-performance${queryString({ ...params })}`),
    revenue: (params: AnalyticsQueryParams) =>
      request<RevenueBreakdown>(`/api/analytics/revenue${queryString({ ...params })}`),
    geographic: (params: AnalyticsQueryParams) =>
      request<GeographicBreakdown>(`/api/analytics/geographic${queryString({ ...params })}`),
    timeSeries: (params: AnalyticsQueryParams & { granularity?: "day" | "week" }) =>
      request<TimeSeriesData>(`/api/analytics/time-series${queryString({ ...params })}`),
    riders: (params: AnalyticsQueryParams) =>
      request<RiderMetrics>(`/api/analytics/riders${queryString({ ...params })}`),
  },

  hubs: {
    list: () => request<Hub[]>("/api/hubs"),
  },

  /** Public customer tracking. No sign-in; never sends a staff session. */
  track: {
    get: (token: string) =>
      request<PublicTrackingView>(`/api/track/${encodeURIComponent(token)}`, undefined, { anonymous: true }),
    lookupAwb: (input: AwbLookupInput) =>
      request<{ token: string }>(
        "/api/track/lookup",
        { method: "POST", body: JSON.stringify(input) },
        { anonymous: true },
      ),
    requestOtp: (input: OtpRequestInput) =>
      request<OtpChallenge>("/api/track/otp", { method: "POST", body: JSON.stringify(input) }, { anonymous: true }),
    verifyOtp: (input: OtpVerifyInput) =>
      request<OtpVerifyResult>(
        "/api/track/otp/verify",
        { method: "POST", body: JSON.stringify(input) },
        { anonymous: true },
      ),
    /** The session travels in a header, never the URL, so it stays out of history and logs. */
    deliveryCode: (token: string, sessionToken: string) =>
      request<DeliveryCodeReveal>(
        `/api/track/${encodeURIComponent(token)}/delivery-code`,
        { headers: { "Content-Type": "application/json", "X-Tracking-Session": sessionToken } },
        { anonymous: true },
      ),
    report: (token: string, input: ProblemReportInput) =>
      request<ProblemReportReceipt>(
        `/api/track/${encodeURIComponent(token)}/report`,
        { method: "POST", body: JSON.stringify(input) },
        { anonymous: true },
      ),
  },

  auth: {
    login: (email: string, password: string) =>
      request<AuthSession>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    signup: (input: SignupInput) =>
      request<AuthSession>("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    me: (token: string) =>
      request<User>("/api/auth/me", {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      }),
    forgotPassword: (email: string) =>
      request<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    resetPassword: (token: string, newPassword: string) =>
      request<{ message: string }>("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
      }),
    logout: () =>
      request<{ message: string }>("/api/auth/logout", { method: "POST" }),
  },
} as const;

export { ApiClientError };
