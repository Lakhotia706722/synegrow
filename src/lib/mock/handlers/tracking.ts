import { http, HttpResponse, delay } from "msw";
import { getAll, getById, runTransaction } from "@/lib/mock/db";
import { type Notification, type Order, type OtpVerifyResult, type ProblemReportReceipt } from "@/lib/types";
import {
  PROBLEM_CATEGORIES,
  awbLookupSchema,
  otpRequestSchema,
  otpVerifySchema,
  problemReportSchema,
  trackingTokenSchema,
} from "@/lib/validations/tracking";
import { isTrackingLinkExpired, toPublicShipmentSummary, toPublicTrackingView } from "@/features/tracking/public-view";
import { createNotification } from "@/features/notifications/service";
import { broadcastChange } from "@/lib/mock/sync";
import { secureRandomString } from "@/lib/mock/id";
import { RATE_LIMITS, type RateLimitResult, checkRateLimit, consumeAttempt, recordAttempt } from "@/lib/mock/rate-limit";
import {
  checkDeliverySession,
  createChallenge,
  createDeliverySession,
  verifyChallenge,
} from "@/lib/mock/customer-verification";
import { err, issueDetails, ok, readJson } from "./auth-guard";

/*
 * Public customer tracking API. No sign-in: access comes from an unguessable
 * tracking token, or from proving the customer's mobile number.
 *
 * NOT PRODUCTION SECURITY (see auth-guard.ts). These handlers run in the
 * visitor's browser, so a determined visitor can read IndexedDB directly. The
 * rules below model what a real tracking API must enforce on its server:
 *  - every response is built by toPublicTrackingView / toPublicShipmentSummary,
 *    never by trimming a full order in the UI;
 *  - malformed, unknown and mismatched lookups all get the same answer;
 *  - lookups, codes and reports are rate-limited;
 *  - the delivery code needs a verified mobile session, not just the link.
 */

const CLIENT = "client";
const REPORT_DUPLICATE_WINDOW_MS = 30 * 60_000;

const notFound = () => err("TRACKING_NOT_FOUND", "We couldn't find a shipment for that tracking link", 404);
const lookupFailed = () =>
  err("LOOKUP_FAILED", "We couldn't match that AWB and mobile number. Check both and try again.", 404);

function tooMany(result: RateLimitResult): Response {
  const minutes = Math.max(1, Math.ceil(result.retryAfterMs / 60_000));
  return err("RATE_LIMITED", `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, 429, {
    retryAfterSeconds: [String(Math.ceil(result.retryAfterMs / 1000))],
  });
}

async function findByToken(token: string): Promise<Order | undefined> {
  const orders = await getAll("orders");
  return orders.find((o) => o.trackingToken === token);
}

async function eventsFor(orderId: string) {
  return (await getAll("tracking_events")).filter((e) => e.orderId === orderId);
}

async function merchantName(merchantId: string): Promise<string> {
  return (await getById("merchants", merchantId))?.businessName ?? "Your seller";
}

/** Resolves a token from the URL, counting misses against the guessing limit. */
async function resolveToken(raw: unknown): Promise<{ order: Order } | Response> {
  const limit = checkRateLimit(`track:miss:${CLIENT}`, RATE_LIMITS.unknownToken);
  if (!limit.allowed) return tooMany(limit);

  const parsed = trackingTokenSchema.safeParse(raw);
  const order = parsed.success ? await findByToken(parsed.data) : undefined;
  if (!order) {
    recordAttempt(`track:miss:${CLIENT}`, RATE_LIMITS.unknownToken);
    return notFound();
  }
  return { order };
}

export const trackingHandlers = [
  // ── A shipment's public view ──────────────────────────────────────────────
  http.get("/api/track/:token", async ({ params }) => {
    await delay(80);
    const resolved = await resolveToken(params["token"]);
    if (resolved instanceof Response) return resolved;
    const { order } = resolved;

    const now = new Date();
    const events = await eventsFor(order.id);
    if (isTrackingLinkExpired(order, events, now)) {
      return err("TRACKING_EXPIRED", "This tracking link has expired", 410);
    }
    const rider = order.riderId ? await getById("riders", order.riderId) : undefined;
    const view = toPublicTrackingView(order, events, {
      merchantName: await merchantName(order.merchantId),
      rider,
      now,
    });
    return HttpResponse.json(ok(view));
  }),

  // ── Method A: AWB + last four digits of the mobile ───────────────────────
  http.post("/api/track/lookup", async ({ request }) => {
    await delay(150);
    const parsed = awbLookupSchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Check the details you entered", 400, issueDetails(parsed.error.issues));
    const { awb, phoneLast4 } = parsed.data;

    const client = consumeAttempt(`track:awb:${CLIENT}`, RATE_LIMITS.awbLookupPerClient);
    if (!client.allowed) return tooMany(client);
    const perAwb = consumeAttempt(`track:awb:${awb}`, RATE_LIMITS.awbLookupPerAwb);
    if (!perAwb.allowed) return tooMany(perAwb);

    const order = (await getAll("orders")).find((o) => o.awb === awb);
    const phone = order?.customer?.phone ?? "";
    // Orders with no recorded mobile can't be looked up this way: there is nothing to match.
    if (!order || !order.trackingToken || phone.length < 4 || phone.slice(-4) !== phoneLast4) return lookupFailed();
    if (isTrackingLinkExpired(order, await eventsFor(order.id), new Date())) return lookupFailed();

    return HttpResponse.json(ok({ token: order.trackingToken }));
  }),

  // ── Method B and the delivery code: send a code to the mobile ────────────
  http.post("/api/track/otp", async ({ request }) => {
    await delay(150);
    const parsed = otpRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Check the details you entered", 400, issueDetails(parsed.error.issues));
    const input = parsed.data;

    let eligible = true;
    let token: string | undefined;
    if (input.purpose === "delivery_code") {
      const resolved = await resolveToken(input.token);
      if (resolved instanceof Response) return resolved;
      const { order } = resolved;
      if (order.status !== "outForDelivery" || !order.deliveryOtp) {
        return err("DELIVERY_CODE_UNAVAILABLE", "The delivery code is available once your shipment is out for delivery", 409);
      }
      token = input.token;
      // A number that isn't the customer's gets the same answer but never receives a code.
      eligible = order.customer?.phone === input.phone;
    }
    // Lookup always sends a code, so the answer never reveals whether a number has shipments.

    const client = consumeAttempt(`track:otp:${CLIENT}`, RATE_LIMITS.otpSendPerClient);
    if (!client.allowed) return tooMany(client);
    const perPhone = consumeAttempt(`track:otp:${input.phone}`, RATE_LIMITS.otpSendPerPhone);
    if (!perPhone.allowed) return tooMany(perPhone);

    return HttpResponse.json(ok(createChallenge({ purpose: input.purpose, phone: input.phone, token, eligible })));
  }),

  http.post("/api/track/otp/verify", async ({ request }) => {
    await delay(150);
    const parsed = otpVerifySchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Enter the 6-digit code", 400, issueDetails(parsed.error.issues));

    const result = verifyChallenge(parsed.data.challengeId, parsed.data.code);
    if (!result.ok) {
      if (result.reason === "invalid") {
        return err("OTP_INVALID", `That code isn't right. ${result.attemptsLeft} attempt${result.attemptsLeft === 1 ? "" : "s"} left.`, 400);
      }
      return err(
        "OTP_EXPIRED",
        result.reason === "locked" ? "Too many wrong codes. Request a new code." : "This code has expired. Request a new code.",
        410,
      );
    }

    const now = new Date();
    if (result.purpose === "lookup") {
      const [orders, merchants, events] = await Promise.all([getAll("orders"), getAll("merchants"), getAll("tracking_events")]);
      const names = new Map(merchants.map((m) => [m.id, m.businessName]));
      const shipments = orders
        .filter((o) => o.customer?.phone === result.phone)
        .filter((o) => !isTrackingLinkExpired(o, events.filter((e) => e.orderId === o.id), now))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 20)
        .flatMap((o) => toPublicShipmentSummary(o, names.get(o.merchantId) ?? "Your seller") ?? []);
      const body: OtpVerifyResult = { purpose: "lookup", shipments };
      return HttpResponse.json(ok(body));
    }

    const body: OtpVerifyResult = {
      purpose: "delivery_code",
      session: createDeliverySession(result.token ?? "", result.phone, now.getTime()),
    };
    return HttpResponse.json(ok(body));
  }),

  // ── The delivery code, for a verified customer ───────────────────────────
  http.get("/api/track/:token/delivery-code", async ({ params, request }) => {
    await delay(80);
    const resolved = await resolveToken(params["token"]);
    if (resolved instanceof Response) return resolved;
    const { order } = resolved;

    const session = checkDeliverySession(request.headers.get("X-Tracking-Session") ?? "", order.trackingToken ?? "");
    if (!session || session.phone !== order.customer?.phone) {
      return err("VERIFICATION_REQUIRED", "Verify your mobile number to see the delivery code", 401);
    }
    if (order.status !== "outForDelivery" || !order.deliveryOtp) {
      return err("DELIVERY_CODE_UNAVAILABLE", "The delivery code is available once your shipment is out for delivery", 409);
    }
    return HttpResponse.json(ok({ code: order.deliveryOtp, visibleUntil: new Date(session.expiresAt).toISOString() }));
  }),

  // ── Report a problem ──────────────────────────────────────────────────────
  http.post("/api/track/:token/report", async ({ params, request }) => {
    await delay(200);
    const resolved = await resolveToken(params["token"]);
    if (resolved instanceof Response) return resolved;
    const { order } = resolved;

    const parsed = problemReportSchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Check the details you entered", 400, issueDetails(parsed.error.issues));
    const { category, description, requestId } = parsed.data;

    // Retries and duplicates are answered even over the limit; only a new report is refused.
    const limit = checkRateLimit(`track:report:${CLIENT}`, RATE_LIMITS.reportPerClient);

    const now = Date.now();
    const outcome = await runTransaction(["notifications"], async (tx) => {
      const reports = (await tx.getAll("notifications")).filter(
        (n) => n.type === "customer_report" && n.entityId === order.id && n.report,
      );
      const same =
        reports.find((n) => n.report?.requestId === requestId) ??
        reports.find((n) => n.report?.category === category && now - new Date(n.createdAt).getTime() < REPORT_DUPLICATE_WINDOW_MS);
      if (same?.report) {
        const receipt: ProblemReportReceipt = { reference: same.report.reference, receivedAt: same.createdAt, duplicate: true };
        return { receipt, created: undefined };
      }
      if (!limit.allowed) return { receipt: undefined, created: undefined };

      const reference = `RPT-${secureRandomString(8)}`;
      const label = PROBLEM_CATEGORIES[category];
      const notification: Notification = {
        ...createNotification({
          type: "customer_report",
          title: `Customer reported a problem on ${order.awb}`,
          body: `${label}. Reference ${reference}.`,
          entityId: order.id,
          entityType: "order",
          recipients: [{ role: "merchant", merchantId: order.merchantId }, { role: "admin" }],
        }),
        report: { reference, category, ...(description ? { description } : {}), requestId },
      };
      tx.put("notifications", notification);
      const receipt: ProblemReportReceipt = { reference, receivedAt: notification.createdAt, duplicate: false };
      return { receipt, created: notification };
    });

    if (!outcome.receipt) return tooMany(limit);
    if (outcome.created) {
      recordAttempt(`track:report:${CLIENT}`, RATE_LIMITS.reportPerClient);
      broadcastChange("notification-created", outcome.created);
    }
    return HttpResponse.json(ok(outcome.receipt));
  }),
];
