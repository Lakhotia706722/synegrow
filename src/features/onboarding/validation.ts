import { z } from "zod";
import { MERCHANT_CATEGORIES } from "./types";

export const businessStepSchema = z.object({
  businessName: z.string().min(2, "Business name must be at least 2 characters"),
  category: z.enum(MERCHANT_CATEGORIES, {
    message: "Please select a category",
  }),
  gstin: z
    .string()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d][A-Z]$/, "Invalid GSTIN format")
    .or(z.literal(""))
    .optional(),
});

export const contactStepSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email"),
  phone: z.string().regex(/^\+91\d{10}$/, "Phone must be +91 followed by 10 digits"),
});

export const addressStepSchema = z.object({
  addressLine1: z.string().min(1, "Address is required"),
  addressLine2: z.string().optional(),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  pinCode: z.string().regex(/^\d{6}$/, "PIN code must be exactly 6 digits"),
  landmark: z.string().optional(),
});

export const planStepSchema = z.object({
  plan: z.enum(["starter", "growth", "enterprise"]),
});
