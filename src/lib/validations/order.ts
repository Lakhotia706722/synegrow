import { z } from "zod";
import { addressSchema } from "./address";

const orderItemSchema = z.object({
  name: z.string().min(1),
  sku: z.string().min(1),
  quantity: z.number().int().positive(),
  valuePaise: z.number().int().nonnegative(),
});

/** Same phone rule the booking form has used since Phase 5. */
export const INDIAN_MOBILE = /^\+91\d{10}$/;

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(100, "Customer name is too long"),
  phone: z.string().regex(INDIAN_MOBILE, "Customer phone must be +91 followed by 10 digits"),
  email: z.string().email("Invalid customer email").optional(),
});

export type CustomerInput = z.infer<typeof customerSchema>;

export const createOrderSchema = z.object({
  merchantId: z.string().min(1),
  serviceType: z.enum(["instant", "sameDay", "nextDay", "onDemand"]),
  customer: customerSchema,
  pickupAddress: addressSchema,
  deliveryAddress: addressSchema,
  items: z.array(orderItemSchema).min(1, "At least one item is required"),
  weightGrams: z.number().positive("Weight must be positive"),
  dimensions: z
    .object({
      lengthCm: z.number().positive(),
      widthCm: z.number().positive(),
      heightCm: z.number().positive(),
    })
    .optional(),
  codAmountPaise: z.number().int().nonnegative().optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

/**
 * Normalises a phone typed in a form or CSV to +91XXXXXXXXXX. Accepts 10 digits,
 * a leading 0 or 91, spaces, dashes and brackets. Returns the input unchanged
 * (so validation reports it) when it cannot be normalised.
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/[\s\-().]/g, "").replace(/^\+/, "");
  if (/^\d{10}$/.test(digits)) return `+91${digits}`;
  if (/^0\d{10}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91\d{10}$/.test(digits)) return `+${digits}`;
  return raw.trim();
}
