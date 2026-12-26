import { type User } from "@/lib/types";

export const DEMO_PASSWORD = "Demo@1234";

export function generateDemoUsers(firstMumbaiRiderId: string): User[] {
  return [
    {
      id: "USR-0001",
      name: "Priya Sharma",
      email: "priya@demo.synegrow.com",
      phone: "+919876543210",
      role: "merchant",
      merchantId: "MER-0001",
      password: DEMO_PASSWORD,
      createdAt: "2024-01-15T10:00:00.000Z",
      onboardingComplete: true,
    },
    {
      id: "USR-0002",
      name: "Ravi Kumar",
      email: "ops@demo.synegrow.com",
      phone: "+919876543211",
      role: "merchant",
      merchantId: "MER-0001",
      password: DEMO_PASSWORD,
      createdAt: "2024-02-01T10:00:00.000Z",
      onboardingComplete: true,
    },
    {
      id: "USR-0003",
      name: "Amit Patil",
      email: "rider@demo.synegrow.com",
      phone: "+919876543212",
      role: "rider",
      riderId: firstMumbaiRiderId,
      password: DEMO_PASSWORD,
      createdAt: "2024-03-01T10:00:00.000Z",
    },
    {
      id: "USR-0004",
      name: "Deepak Verma",
      email: "admin@demo.synegrow.com",
      phone: "+919876543213",
      role: "admin",
      password: DEMO_PASSWORD,
      createdAt: "2024-01-01T10:00:00.000Z",
    },
  ];
}

/**
 * Demo accounts must always accept the advertised credentials, even if earlier
 * sessions changed them. Returns the records to write: missing demo users, plus
 * existing ones with email, role and password restored. Other fields the user
 * changed (e.g. a merchant linked during onboarding) are kept. Non-demo users
 * are never touched.
 */
export function reconcileDemoUsers(existing: User[], seedUsers: User[]): User[] {
  const byId = new Map(existing.map((u) => [u.id, u]));
  const updates: User[] = [];
  for (const seed of seedUsers) {
    const current = byId.get(seed.id);
    if (!current) {
      updates.push(seed);
    } else if (
      current.password !== seed.password ||
      current.email !== seed.email ||
      current.role !== seed.role
    ) {
      updates.push({ ...current, email: seed.email, role: seed.role, password: seed.password });
    }
  }
  return updates;
}

export const DEMO_ACCOUNTS = [
  { label: "Merchant", email: "priya@demo.synegrow.com", role: "merchant" as const },
  { label: "Operations", email: "ops@demo.synegrow.com", role: "merchant" as const },
  { label: "Rider", email: "rider@demo.synegrow.com", role: "rider" as const },
  { label: "Admin", email: "admin@demo.synegrow.com", role: "admin" as const },
] as const;
