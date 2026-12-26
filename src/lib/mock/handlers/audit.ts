import { http, HttpResponse, delay } from "msw";
import { getAll } from "@/lib/mock/db";
import { ok, requireCaller } from "./auth-guard";

export const auditHandlers = [
  /** Admin actions, newest first. Optional `entityId` narrows to one order or rider. */
  http.get("/api/admin/audit", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const url = new URL(request.url);
    const entityId = url.searchParams.get("entityId");
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") ?? "100") || 100));

    let entries = await getAll("audit_log");
    if (entityId) entries = entries.filter((e) => e.entityId === entityId);
    entries.sort((a, b) => b.at.localeCompare(a.at));
    return HttpResponse.json(ok(entries.slice(0, limit)));
  }),
];
