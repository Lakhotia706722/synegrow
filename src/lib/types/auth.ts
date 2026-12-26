import { type User, type UserRole } from "./user";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignupData {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  role: Extract<UserRole, "merchant" | "rider">;
}

export interface AuthSession {
  user: User;
  token: string;
  expiresAt: string;
}

export interface AuthToken {
  userId: string;
  role: UserRole;
  exp: number;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirm {
  token: string;
  newPassword: string;
  confirmPassword: string;
}
