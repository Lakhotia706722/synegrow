import { z } from "zod";
import { addressSchema } from "./address";
import { normalizeIndianPhone } from "./order";

export const createMerchantSchema = z.object({
  name: z.string().min(1, "Name is required"),
  businessName: z.string().min(1, "Business name is required"),
  email: z.string().email("Invalid email"),
  phone: z.string().regex(/^\+91\d{10}$/, "Phone must be +91 followed by 10 digits"),
  gstin: z
    .string()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d][A-Z]$/, "Invalid GSTIN format")
    .optional(),
  address: addressSchema,
  category: z.string().min(1),
  plan: z.enum(["starter", "growth", "enterprise"]),
});

export const updateMerchantSchema = createMerchantSchema.partial();

export type CreateMerchantInput = z.infer<typeof createMerchantSchema>;

/**
 * Fields a merchant may change on their own profile (PATCH /api/merchants/:id).
 * Plan, status, ID and creation date are platform-controlled; any other key is
 * rejected. GSTIN format is not re-checked here, so the settings form keeps
 * accepting what it accepted in Phase 5.
 */
export const merchantProfileUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    businessName: z.string().trim().min(1, "Business name is required").max(120),
    email: z.string().email("Invalid email"),
    // Accept the spellings people type (98765 43210, 098…, 91…) and store +91XXXXXXXXXX.
    phone: z
      .string()
      .transform(normalizeIndianPhone)
      .pipe(z.string().regex(/^\+91\d{10}$/, "Enter a 10-digit Indian mobile number")),
    gstin: z.string().trim().max(15),
    address: addressSchema,
    category: z.string().trim().min(1).max(60),
  })
  .partial()
  .strict();

export type MerchantProfileUpdate = z.infer<typeof merchantProfileUpdateSchema>;
