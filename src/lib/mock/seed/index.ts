import { type Order, type Merchant, type Rider, type Hub, type DeliveryZone, type TrackingEvent, type User } from "@/lib/types";
import { createRng } from "../random";
import { HUBS, ZONES } from "./geography";
import { generateMerchants } from "./merchants";
import { generateRiders } from "./riders";
import { generateOrders } from "./orders";
import { generateDemoUsers } from "./users";

export interface SeedData {
  merchants: Merchant[];
  riders: Rider[];
  hubs: Hub[];
  zones: DeliveryZone[];
  orders: Order[];
  trackingEvents: TrackingEvent[];
  users: User[];
}

export function generateSeedData(seed = 42): SeedData {
  const rng = createRng(seed);

  const merchants = generateMerchants(rng);
  const riders = generateRiders(rng);
  const { orders, trackingEvents } = generateOrders(rng, merchants, riders);

  const mumbaiRiders = riders.filter((r) => r.hubId.startsWith("HUB-MUM"));
  const firstMumbaiRiderId = mumbaiRiders[0]?.id ?? "RDR-0001";
  const users = generateDemoUsers(firstMumbaiRiderId);

  const hubs = HUBS.map((hub) => ({
    ...hub,
    activeRiders: riders.filter(
      (r) => r.hubId === hub.id && r.status !== "offline",
    ).length,
  }));

  return {
    merchants,
    riders,
    hubs,
    zones: ZONES,
    orders,
    trackingEvents,
    users,
  };
}
