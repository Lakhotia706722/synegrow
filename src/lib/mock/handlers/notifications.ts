import { http, HttpResponse, delay } from "msw";
import { getAll, runTransaction } from "@/lib/mock/db";
import { getNotifications, isVisibleTo, markAsRead } from "@/features/notifications/service";
import { err, ok, requireCaller } from "./auth-guard";

export const notificationHandlers = [
  /** The caller's own notifications: their business's (merchant), their own (rider) or the platform's (admin). */
  http.get("/api/notifications", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;

    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get("unreadOnly") === "true";
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? "50") || 50));
    const offset = Math.max(0, Number(url.searchParams.get("offset") ?? "0") || 0);

    const mine = (await getAll("notifications")).filter((n) => isVisibleTo(n, caller));
    return HttpResponse.json(ok(getNotifications(mine, { unreadOnly, limit, offset })));
  }),

  http.patch("/api/notifications/:id", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;

    const id = params["id"] as string;
    const updated = await runTransaction(["notifications"], async (tx) => {
      const notif = await tx.get("notifications", id);
      if (!notif || !isVisibleTo(notif, caller)) return null;
      const next = markAsRead(notif);
      tx.put("notifications", next);
      return next;
    });
    if (!updated) return err("NOT_FOUND", "Notification not found", 404);
    return HttpResponse.json(ok(updated));
  }),
];
