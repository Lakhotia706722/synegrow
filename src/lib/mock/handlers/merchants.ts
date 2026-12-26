import { http, HttpResponse, delay } from "msw";
import { getAll, getById, runTransaction } from "@/lib/mock/db";
import { type Merchant, hasPermission } from "@/lib/types";
import { merchantProfileUpdateSchema } from "@/lib/validations/merchant";
import { broadcastChange } from "@/lib/mock/sync";
import { err, issueDetails, ok, readJson, requireCaller } from "./auth-guard";

export const merchantHandlers = [
  http.get("/api/merchants", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request, "merchants:read");
    if (caller instanceof Response) return caller;
    return HttpResponse.json(ok(await getAll("merchants")));
  }),

  http.get("/api/merchants/:id", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;

    const id = params["id"] as string;
    const own = caller.role === "merchant" && caller.merchantId === id;
    if (!own && !hasPermission(caller.role, "merchants:read")) return err("NOT_FOUND", "Merchant not found", 404);

    const merchant = await getById("merchants", id);
    if (!merchant) return err("NOT_FOUND", "Merchant not found", 404);
    return HttpResponse.json(ok(merchant));
  }),

  /**
   * A merchant may edit their own business profile. Plan, status, ID and
   * creation date are platform-controlled and are rejected here; changing them
   * is Phase 8 admin work.
   */
  http.patch("/api/merchants/:id", async ({ params, request }) => {
    await delay(80);
    const caller = await requireCaller(request, "settings:write");
    if (caller instanceof Response) return caller;

    const id = params["id"] as string;
    if (caller.role !== "merchant" || caller.merchantId !== id) return err("NOT_FOUND", "Merchant not found", 404);

    const parsed = merchantProfileUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) return err("VALIDATION_ERROR", "Invalid profile", 400, issueDetails(parsed.error.issues));

    const updated = await runTransaction(["merchants"], async (tx) => {
      const current = await tx.get("merchants", id);
      if (!current) return null;
      const next: Merchant = { ...current, ...parsed.data, id: current.id };
      tx.put("merchants", next);
      return next;
    });
    if (!updated) return err("NOT_FOUND", "Merchant not found", 404);

    broadcastChange("merchant-updated", updated);
    return HttpResponse.json(ok(updated));
  }),
];
