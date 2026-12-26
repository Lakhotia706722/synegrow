import { type Merchant } from "@/lib/types";
import { type SeededRng } from "../random";
import { HUBS, PINCODE_MAP } from "./geography";

interface MerchantDef {
  name: string;
  businessName: string;
  category: string;
  city: string;
}

const MERCHANT_DEFS: MerchantDef[] = [
  { name: "Priya Sharma", businessName: "Veda Naturals", category: "beauty", city: "Mumbai" },
  { name: "Rahul Kapoor", businessName: "UrbanFit India", category: "fashion", city: "Delhi" },
  { name: "Ananya Nair", businessName: "GlowUp Cosmetics", category: "beauty", city: "Bangalore" },
  { name: "Vikram Desai", businessName: "TechNova Electronics", category: "electronics", city: "Hyderabad" },
  { name: "Meera Patel", businessName: "FreshBite Kitchen", category: "food", city: "Pune" },
  { name: "Arjun Reddy", businessName: "ZenLife Wellness", category: "health", city: "Chennai" },
  { name: "Kavita Joshi", businessName: "Artisan Home Decor", category: "home", city: "Ahmedabad" },
  { name: "Siddharth Menon", businessName: "LoomCraft Textiles", category: "fashion", city: "Kolkata" },
  { name: "Neha Gupta", businessName: "PureGlow Skincare", category: "beauty", city: "Delhi" },
  { name: "Rohan Iyer", businessName: "GadgetHub India", category: "electronics", city: "Bangalore" },
];

export function generateMerchants(rng: SeededRng): Merchant[] {
  return MERCHANT_DEFS.map((def, i) => {
    const cityHubs = HUBS.filter((h) => h.city === def.city);
    const hub = rng.pick(cityHubs);
    const hubPincodes = [...PINCODE_MAP.entries()]
      .filter(([, entry]) => entry.hubId === hub.id)
      .map(([pc]) => pc);
    const pincode = rng.pick(hubPincodes);
    const entry = PINCODE_MAP.get(pincode)!;

    const id = `MER-${String(i + 1).padStart(4, "0")}`;
    const plans = ["starter", "growth", "enterprise"] as const;

    return {
      id,
      name: def.name,
      businessName: def.businessName,
      email: `${def.name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      phone: `+91${rng.int(7000000000, 9999999999)}`,
      address: {
        line1: `${rng.int(1, 500)}, ${hub.name.replace(" Hub", "")}`,
        city: def.city,
        state: entry.state,
        pinCode: pincode,
        lat: hub.lat + rng.float(-0.01, 0.01),
        lng: hub.lng + rng.float(-0.01, 0.01),
      },
      plan: rng.pick(plans),
      status: "active" as const,
      category: def.category,
      createdAt: new Date(2024, rng.int(0, 11), rng.int(1, 28)).toISOString(),
    };
  });
}
