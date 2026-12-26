import { type OrderCustomer } from "@/lib/types";
import { createRng } from "../random";

const FIRST = [
  "Aarav", "Diya", "Kabir", "Isha", "Vihaan", "Anika", "Reyansh", "Myra", "Arjun", "Saanvi",
  "Ishaan", "Aadhya", "Vivaan", "Kiara", "Advait", "Navya", "Rudra", "Pari", "Atharv", "Riya",
];
const LAST = [
  "Mehta", "Rao", "Iyer", "Bose", "Khanna", "Pillai", "Chopra", "Kulkarni", "Banerjee", "Malhotra",
  "Ghosh", "Menon", "Saxena", "Bhat", "Kapoor", "Naidu", "Sinha", "Agarwal", "Mishra", "Dutta",
];

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Fictional customer for a seed order, derived from the order ID alone so it is
 * identical on every run and does not disturb the main seed sequence. The 555
 * exchange marks the number as fictional sample data.
 */
export function seedCustomerFor(orderId: string): OrderCustomer {
  const rng = createRng(hashString(orderId));
  const first = rng.pick(FIRST);
  const last = rng.pick(LAST);
  return {
    name: `${first} ${last}`,
    phone: `+91955${String(rng.int(0, 9_999_999)).padStart(7, "0")}`,
  };
}

/** Customer placeholder for orders created before customers were recorded. */
export const UNRECORDED_CUSTOMER: OrderCustomer = { name: "Not recorded", phone: "" };

/**
 * Fictional customer used by the public tracking demo: several of the demo
 * rider's daily jobs go to this number, so "track by mobile number" has more
 * than one shipment to list. Fictional sample data (555 exchange).
 */
export const DEMO_TRACKING_CUSTOMER: OrderCustomer = { name: "Ananya Desai", phone: "+919550001234" };

/** Demo-day plan positions (1-based) delivered to DEMO_TRACKING_CUSTOMER. */
export const DEMO_TRACKING_PLAN_NUMBERS: readonly number[] = [3, 4, 6];
