import { type Address } from "./address";

export type MerchantPlan = "starter" | "growth" | "enterprise";
export type MerchantStatus = "active" | "inactive" | "onboarding";

export interface Merchant {
  id: string;
  name: string;
  businessName: string;
  email: string;
  phone: string;
  gstin?: string;
  address: Address;
  plan: MerchantPlan;
  status: MerchantStatus;
  category: string;
  createdAt: string;
}
