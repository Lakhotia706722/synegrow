import { http, HttpResponse, delay } from "msw";
import { type ApiResponse, type ApiError, type ServiceType } from "@/lib/types";
import { checkServiceability } from "@/features/orders/serviceability";
import { calculatePrice } from "@/features/orders/pricing";
import { pricingRequestSchema } from "@/lib/validations/pricing";
import { getAll } from "../db";
import { requireCaller } from "./auth-guard";

function ok<T>(data: T): ApiResponse<T> {
  return { success: true, data };
}

function err(code: string, message: string, status: number, details?: Record<string, string[]>): Response {
  const body: ApiError = { success: false, error: { code, message, details } };
  return HttpResponse.json(body, { status });
}

export const serviceabilityHandlers = [
  /**
   * The hub directory (name, city, position, pincodes): network facts, not
   * private data, so any signed-in user may read it. The client has offered
   * `api.hubs.list()` since Phase 2; the rider app uses it for hub names.
   */
  http.get("/api/hubs", async ({ request }) => {
    await delay(40);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;
    const hubs = (await getAll("hubs")).sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    return HttpResponse.json(ok(hubs));
  }),

  http.post("/api/serviceability", async ({ request }) => {
    await delay(60);
    const body = (await request.json()) as {
      pickupPincode?: string;
      deliveryPincode?: string;
      serviceType?: ServiceType;
    };

    if (!body.pickupPincode || !body.deliveryPincode || !body.serviceType) {
      return err("VALIDATION_ERROR", "pickupPincode, deliveryPincode and serviceType are required", 400);
    }

    const result = checkServiceability(body.pickupPincode, body.deliveryPincode, body.serviceType);
    return HttpResponse.json(ok(result));
  }),

  http.post("/api/pricing", async ({ request }) => {
    await delay(60);
    const body = await request.json();
    const parsed = pricingRequestSchema.safeParse(body);

    if (!parsed.success) {
      const details: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".");
        if (!details[key]) details[key] = [];
        details[key].push(issue.message);
      }
      return err("VALIDATION_ERROR", "Invalid pricing request", 400, details);
    }

    const breakdown = calculatePrice(parsed.data);
    return HttpResponse.json(ok({ breakdown, serviceType: parsed.data.serviceType }));
  }),
];
