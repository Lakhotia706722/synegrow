import { type UserRole } from "./user";

export type Permission =
  | "orders:read"
  | "orders:write"
  | "orders:bulk"
  | "analytics:read"
  | "billing:read"
  | "billing:write"
  | "inventory:read"
  | "inventory:write"
  | "integrations:read"
  | "integrations:write"
  | "riders:read"
  | "riders:manage"
  | "merchants:read"
  | "merchants:manage"
  | "hubs:read"
  | "hubs:manage"
  | "settings:read"
  | "settings:write"
  | "admin:platform"
  | "rider:tasks"
  | "rider:earnings";

export interface RoleConfig {
  label: string;
  description: string;
  redirectTo: string;
  routes: string[];
  permissions: Permission[];
}

export const ROLE_CONFIGS: Record<UserRole, RoleConfig> = {
  merchant: {
    label: "Merchant",
    description: "D2C brand owner or operations staff",
    redirectTo: "/merchant",
    routes: ["/merchant"],
    permissions: [
      "orders:read",
      "orders:write",
      "analytics:read",
      "billing:read",
      "billing:write",
      "inventory:read",
      "inventory:write",
      "integrations:read",
      "integrations:write",
      "settings:read",
      "settings:write",
    ],
  },
  admin: {
    label: "Administrator",
    description: "Platform administrator",
    redirectTo: "/admin",
    routes: ["/admin"],
    permissions: [
      "orders:read",
      "orders:write",
      "orders:bulk",
      "analytics:read",
      "billing:read",
      "billing:write",
      "riders:read",
      "riders:manage",
      "merchants:read",
      "merchants:manage",
      "hubs:read",
      "hubs:manage",
      "settings:read",
      "settings:write",
      "admin:platform",
    ],
  },
  rider: {
    label: "Rider",
    description: "Delivery rider",
    redirectTo: "/rider",
    routes: ["/rider"],
    permissions: ["rider:tasks", "rider:earnings", "settings:read"],
  },
  customer: {
    label: "Customer",
    description: "End customer tracking deliveries",
    redirectTo: "/track",
    routes: ["/track"],
    permissions: [],
  },
} as const;

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_CONFIGS[role].permissions.includes(permission);
}

export function canAccessRoute(role: UserRole, path: string): boolean {
  const config = ROLE_CONFIGS[role];
  return config.routes.some((route) => path.startsWith(route));
}

export function getRedirectForRole(role: UserRole): string {
  return ROLE_CONFIGS[role].redirectTo;
}
