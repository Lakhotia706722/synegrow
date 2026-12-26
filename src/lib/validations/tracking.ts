import { z } from "zod";
import { INDIAN_MOBILE, normalizeIndianPhone } from "./order";

/** 128-bit token, as issued by newTrackingToken(). Anything else is refused before any lookup. */
export const TRACKING_TOKEN = /^[0-9a-f]{32}$/;

export const trackingTokenSchema = z.string().regex(TRACKING_TOKEN);

/** AWBs: runtime `SYN` + 10 digits, demo `SYNDEMO…`. Accepts any case and stray spaces. */
export const awbSchema = z
  .string()
  .transform((v) => v.replace(/\s+/g, "").toUpperCase())
  .pipe(z.string().regex(/^SYN[A-Z0-9]{6,20}$/, "Enter the AWB printed on your shipping label, e.g. SYN1234567890"));

export const awbLookupSchema = z.object({
  awb: awbSchema,
  phoneLast4: z.string().trim().regex(/^\d{4}$/, "Enter the last 4 digits of your mobile number"),
});

export const customerPhoneSchema = z
  .string()
  .transform(normalizeIndianPhone)
  .pipe(z.string().regex(INDIAN_MOBILE, "Enter a 10-digit Indian mobile number"));

export const otpRequestSchema = z.discriminatedUnion("purpose", [
  z.object({ purpose: z.literal("lookup"), phone: customerPhoneSchema }),
  z.object({ purpose: z.literal("delivery_code"), phone: customerPhoneSchema, token: trackingTokenSchema }),
]);

export const otpVerifySchema = z.object({
  challengeId: z.string().min(1).max(64),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const PROBLEM_CATEGORIES = {
  delivery_delayed: "Delivery delayed",
  incorrect_tracking: "Incorrect tracking information",
  unable_to_receive: "Unable to receive the delivery",
  other: "Other issue",
} as const;

export type ProblemCategory = keyof typeof PROBLEM_CATEGORIES;

/** Removes control characters (keeps line breaks and tabs) so stored text is plain. */
export function toPlainText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

export const problemReportSchema = z.object({
  category: z.enum(Object.keys(PROBLEM_CATEGORIES) as [ProblemCategory, ...ProblemCategory[]], {
    error: "Choose what the problem is",
  }),
  description: z
    .string()
    .transform(toPlainText)
    .pipe(z.string().max(500, "Keep it under 500 characters"))
    .optional()
    .transform((v) => (v ? v : undefined)),
  requestId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
});

export type AwbLookupInput = z.input<typeof awbLookupSchema>;
export type OtpRequestInput = z.input<typeof otpRequestSchema>;
export type OtpVerifyInput = z.input<typeof otpVerifySchema>;
export type ProblemReportInput = z.input<typeof problemReportSchema>;
