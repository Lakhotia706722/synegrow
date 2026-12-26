export type UserRole = "merchant" | "admin" | "rider" | "customer";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  merchantId?: string;
  riderId?: string;
  password: string;
  avatarUrl?: string;
  createdAt: string;
  onboardingComplete?: boolean;
}
