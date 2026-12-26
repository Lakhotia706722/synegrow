import { z } from "zod";
import { FAILURE_REASONS } from "@/lib/types/order";
import { geoPointSchema } from "./map";

const version = z.number().int().nonnegative();
const otp = z.string().regex(/^\d{4}$/, "OTP must be 4 digits");

/**
 * Every lifecycle change goes through one of these actions. `expectedVersion`
 * is the order version the caller last saw; a mismatch is rejected as stale.
 */
export const orderActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("confirm"), expectedVersion: version }),
  z.object({ type: z.literal("request-rider"), expectedVersion: version }),
  z.object({ type: z.literal("assign"), expectedVersion: version, riderId: z.string().min(1) }),
  z.object({ type: z.literal("accept-offer"), expectedVersion: version }),
  z.object({ type: z.literal("decline-offer"), expectedVersion: version }),
  z.object({ type: z.literal("pickup"), expectedVersion: version, otp }),
  z.object({ type: z.literal("start-transit"), expectedVersion: version }),
  z.object({ type: z.literal("out-for-delivery"), expectedVersion: version }),
  z.object({ type: z.literal("deliver"), expectedVersion: version, otp }),
  z
    .object({
      type: z.literal("fail"),
      expectedVersion: version,
      reason: z.enum(FAILURE_REASONS),
      note: z.string().trim().max(280).optional(),
    })
    .refine((a) => a.reason !== "other" || (a.note?.length ?? 0) > 0, {
      message: "A note is required when the reason is Other",
      path: ["note"],
    }),
  z.object({
    type: z.literal("reattempt"),
    expectedVersion: version,
    /** Admin only: allow a reattempt past the attempt limit. */
    override: z.literal(true).optional(),
    overrideReason: z.string().trim().min(5).max(280).optional(),
  }),
  z.object({ type: z.literal("rto"), expectedVersion: version }),
  z.object({ type: z.literal("cancel"), expectedVersion: version }),
  /** Admin: send the 30-second offer to one chosen eligible rider. */
  z.object({ type: z.literal("offer"), expectedVersion: version, riderId: z.string().min(1) }),
  /** Admin: hand an assigned (not yet picked up) order to another available rider. */
  z.object({ type: z.literal("reassign"), expectedVersion: version, riderId: z.string().min(1) }),
  /** Admin: mark the order's exception as seen. Does not change the status. */
  z.object({
    type: z.literal("acknowledge"),
    expectedVersion: version,
    note: z.string().trim().max(280).optional(),
  }),
  /** Admin: escalate the order's exception to the merchant. Does not change the status. */
  z.object({
    type: z.literal("escalate"),
    expectedVersion: version,
    note: z.string().trim().min(5, "Add a short note (at least 5 characters)").max(280),
  }),
]);

export type OrderAction = z.infer<typeof orderActionSchema>;
export type OrderActionType = OrderAction["type"];

export const riderAvailabilitySchema = z.object({
  status: z.enum(["available", "offline"]),
  /** Recorded in the audit log when an admin changes someone else's availability. */
  reason: z.string().trim().max(280).optional(),
});

export const riderLocationSchema = z.object({
  location: geoPointSchema,
});
