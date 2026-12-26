import { z } from "zod";

export const pricingRequestSchema = z.object({
  serviceType: z.enum(["instant", "sameDay", "nextDay", "onDemand"]),
  distanceKm: z.number().nonnegative(),
  weightGrams: z.number().positive("Weight must be positive"),
  codAmountPaise: z.number().int().nonnegative().optional(),
  surgeMultiplier: z.number().min(1).optional(),
});
