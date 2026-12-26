import { type MerchantPlan } from "@/lib/types";

export type OnboardingStep =
  | "business"
  | "contact"
  | "address"
  | "serviceability"
  | "plan"
  | "review"
  | "complete";

export const ONBOARDING_STEPS: OnboardingStep[] = [
  "business",
  "contact",
  "address",
  "serviceability",
  "plan",
  "review",
  "complete",
];

export const STEP_LABELS: Record<OnboardingStep, string> = {
  business: "Business Info",
  contact: "Contact Details",
  address: "Pickup Address",
  serviceability: "Service Check",
  plan: "Select Plan",
  review: "Review",
  complete: "Complete",
};

export const MERCHANT_CATEGORIES = [
  "beauty",
  "fashion",
  "electronics",
  "food",
  "health",
  "home",
  "sports",
  "books",
  "toys",
  "other",
] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  beauty: "Beauty & Wellness",
  fashion: "Fashion & Apparel",
  electronics: "Electronics",
  food: "Food & Beverages",
  health: "Health & Nutrition",
  home: "Home & Living",
  sports: "Sports & Fitness",
  books: "Books & Stationery",
  toys: "Toys & Games",
  other: "Other",
};

export interface OnboardingData {
  businessName: string;
  category: string;
  gstin: string;
  name: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  landmark: string;
  plan: MerchantPlan;
}

export const INITIAL_ONBOARDING_DATA: OnboardingData = {
  businessName: "",
  category: "",
  gstin: "",
  name: "",
  email: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  pinCode: "",
  landmark: "",
  plan: "starter",
};
