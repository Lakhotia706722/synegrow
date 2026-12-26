import { http, HttpResponse, delay } from "msw";
import { getAll, getById, runTransaction } from "@/lib/mock/db";
import { type Order, type Rider, hasPermission } from "@/lib/types";
import { riderAvailabilitySchema, riderLocationSchema } from "@/lib/validations/order-action";
import { activeJobCount } from "@/features/riders/dispatch";
import { createAuditEntry } from "@/features/admin/audit";
import { toRiderSummary, toRiderTaskView } from "@/features/orders/visibility";
import { broadcastChange } from "@/lib/mock/sync";
import { err, issueDetails, ok, readJson, requireCaller } from "./auth-guard";

class HandlerError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function businessNames(): Promise<Map<string, { businessName: string }>> {
  const merchants = await getAll("merchants");
  return new Map(merchants.map((m) => [m.id, { businessName: m.businessName }]));
}

function sortTasks(a: Order, b: Order): number {
  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

export const riderHandlers = [
  // ── Platform rider records (admin) ────────────────────────────────────────
  http.get("/api/riders", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request, "riders:read");
    if (caller instanceof Response) return caller;

    const hubId = new URL(request.url).searchParams.get("hubId");
    let riders = await getAll("riders");
    if (hubId) riders = riders.filter((r) => r.hubId === hubId);
    return HttpResponse.json(ok(riders));
  }),

  /**
   * Admin: the full record. A rider: only themself. A merchant: a summary (no
   * phone, location or earnings), and only for a rider who carries or carried
   * one of their orders.
   */
  http.get("/api/riders/:id", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;

    const rider = await getById("riders", params["id"] as string);
    const notFound = () => err("NOT_FOUND", "Rider not found", 404);
    if (!rider) return notFound();

    if (hasPermission(caller.role, "riders:read")) return HttpResponse.json(ok(rider));
    if (caller.role === "rider") return caller.riderId === rider.id ? HttpResponse.json(ok(rider)) : notFound();
    if (caller.role === "merchant" && caller.merchantId) {
      const orders = await getAll("orders");
      const related = orders.some((o) => o.merchantId === caller.merchantId && o.riderId === rider.id);
      return related ? HttpResponse.json(ok(toRiderSummary(rider))) : notFound();
    }
    return notFound();
  }),

  /** Online/offline. The rider themself, or an admin with riders:manage (audited). */
  http.patch("/api/riders/:id/availability", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;

    const riderId = params["id"] as string;
    const isSelf = caller.role === "rider" && caller.riderId === riderId;
    const isManager = hasPermission(caller.role, "riders:manage");
    if (!isSelf && !isManager) return err("NOT_FOUND", "Rider not found", 404);

    const parsed = riderAvailabilitySchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Invalid availability", 400, issueDetails(parsed.error.issues));
    const reason = parsed.data.reason || undefined;

    try {
      const { rider, audit } = await runTransaction(["riders", "orders", "audit_log"], async (tx) => {
        const current = await tx.get("riders", riderId);
        if (!current) throw new HandlerError("NOT_FOUND", "Rider not found", 404);
        const active = activeJobCount(riderId, await tx.getAll("orders"));

        let status: Rider["status"];
        if (parsed.data.status === "offline") {
          if (active > 0) {
            throw new HandlerError("RIDER_HAS_ACTIVE_TASKS", `Finish or hand over ${active} active job(s) before going offline`, 409);
          }
          status = "offline";
        } else {
          status = active > 0 ? "busy" : "available";
        }

        const updated: Rider = { ...current, status };
        tx.put("riders", updated);
        const entry = isSelf
          ? null
          : createAuditEntry({
              actorUserId: caller.userId,
              actorRole: caller.role,
              action: "rider.availability",
              entityType: "rider",
              entityId: riderId,
              summary: `${current.status} → ${status}`,
              reason,
              at: new Date(),
            });
        if (entry) tx.put("audit_log", entry);
        return { rider: updated, audit: entry };
      });

      broadcastChange("rider-updated", rider);
      if (audit) broadcastChange("audit-created", audit);
      return HttpResponse.json(ok(rider));
    } catch (e) {
      if (e instanceof HandlerError) return err(e.code, e.message, e.status);
      throw e;
    }
  }),

  /**
   * Simulated GPS fix. Only the rider themself, and only while they carry an
   * active job: off-trip positions are never recorded.
   */
  http.patch("/api/riders/:id/location", async ({ params, request }) => {
    await delay(30);
    const caller = await requireCaller(request, "rider:tasks");
    if (caller instanceof Response) return caller;

    const riderId = params["id"] as string;
    if (caller.riderId !== riderId) return err("NOT_FOUND", "Rider not found", 404);

    const parsed = riderLocationSchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Invalid location", 400, issueDetails(parsed.error.issues));

    try {
      const rider = await runTransaction(["riders", "orders"], async (tx) => {
        const current = await tx.get("riders", riderId);
        if (!current) throw new HandlerError("NOT_FOUND", "Rider not found", 404);
        if (activeJobCount(riderId, await tx.getAll("orders")) === 0) {
          throw new HandlerError("NO_ACTIVE_TRIP", "Location is only recorded during an active trip", 409);
        }
        const updated: Rider = {
          ...current,
          currentLocation: parsed.data.location,
          locationUpdatedAt: new Date().toISOString(),
        };
        tx.put("riders", updated);
        return updated;
      });
      broadcastChange("rider-updated", rider);
      return HttpResponse.json(ok(rider));
    } catch (e) {
      if (e instanceof HandlerError) return err(e.code, e.message, e.status);
      throw e;
    }
  }),

  // ── The signed-in rider's own work ────────────────────────────────────────
  http.get("/api/rider/me", async ({ request }) => {
    await delay(40);
    const caller = await requireCaller(request, "rider:tasks");
    if (caller instanceof Response) return caller;
    const rider = caller.riderId ? await getById("riders", caller.riderId) : undefined;
    if (!rider) return err("NOT_FOUND", "Your account is not linked to a rider profile", 404);
    return HttpResponse.json(ok(rider));
  }),

  http.get("/api/rider/tasks", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request, "rider:tasks");
    if (caller instanceof Response) return caller;
    if (!caller.riderId) return err("NOT_FOUND", "Your account is not linked to a rider profile", 404);

    const [orders, names] = await Promise.all([getAll("orders"), businessNames()]);
    const now = Date.now();
    const tasks = orders
      .sort(sortTasks)
      .map((o) => toRiderTaskView(o, caller.riderId!, names.get(o.merchantId), now))
      .filter((t) => t !== null);
    return HttpResponse.json(ok(tasks));
  }),

  http.get("/api/rider/tasks/:id", async ({ params, request }) => {
    await delay(40);
    const caller = await requireCaller(request, "rider:tasks");
    if (caller instanceof Response) return caller;
    if (!caller.riderId) return err("NOT_FOUND", "Task not found", 404);

    const order = await getById("orders", params["id"] as string);
    const merchant = order ? await getById("merchants", order.merchantId) : undefined;
    const task = order ? toRiderTaskView(order, caller.riderId, merchant) : null;
    if (!task) return err("NOT_FOUND", "Task not found", 404);
    return HttpResponse.json(ok(task));
  }),
];
