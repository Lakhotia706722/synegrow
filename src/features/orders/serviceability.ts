import { type ServiceType } from "@/lib/types";
import { type Hub } from "@/lib/types";
import { PINCODE_MAP, getHubForPincode, getServicesForRoute } from "@/lib/mock/seed/geography";

export interface ServiceabilityResult {
  serviceable: boolean;
  serviceType: ServiceType;
  reason?: string;
}

export interface DeliveryEstimate {
  estimatedMinutes: number;
  eta: Date;
}

export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function checkServiceability(
  pickupPincode: string,
  deliveryPincode: string,
  serviceType: ServiceType,
  currentHour = new Date().getHours(),
): ServiceabilityResult {
  const pickupEntry = PINCODE_MAP.get(pickupPincode);
  const deliveryEntry = PINCODE_MAP.get(deliveryPincode);

  if (!pickupEntry) {
    return { serviceable: false, serviceType, reason: "Pickup pincode not in service network" };
  }
  if (!deliveryEntry) {
    return { serviceable: false, serviceType, reason: "Delivery pincode not in service network" };
  }

  const availableServices = getServicesForRoute(pickupPincode, deliveryPincode);
  if (!availableServices.includes(serviceType)) {
    return { serviceable: false, serviceType, reason: `${serviceType} not available for this route` };
  }

  if (serviceType === "instant") {
    const pickupHub = getHubForPincode(pickupPincode);
    const deliveryHub = getHubForPincode(deliveryPincode);
    if (!pickupHub || !deliveryHub) {
      return { serviceable: false, serviceType, reason: "Hub not found" };
    }
    if (pickupHub.id !== deliveryHub.id) {
      return { serviceable: false, serviceType, reason: "Instant delivery requires same hub zone" };
    }
    const dist = calculateDistance(pickupHub.lat, pickupHub.lng, deliveryHub.lat, deliveryHub.lng);
    if (dist > 5) {
      return { serviceable: false, serviceType, reason: "Distance exceeds 5 km limit for instant delivery" };
    }
  }

  if (serviceType === "sameDay" && currentHour >= 13) {
    return { serviceable: false, serviceType, reason: "Same-day cutoff is 1 PM" };
  }

  return { serviceable: true, serviceType };
}

export function getAvailableServices(
  pickupPincode: string,
  deliveryPincode: string,
  currentHour = new Date().getHours(),
): ServiceType[] {
  const allServices: ServiceType[] = ["instant", "sameDay", "nextDay", "onDemand"];
  return allServices.filter(
    (st) => checkServiceability(pickupPincode, deliveryPincode, st, currentHour).serviceable,
  );
}

export function estimateDelivery(
  serviceType: ServiceType,
  pickupHub: Hub,
  deliveryHub: Hub,
): DeliveryEstimate {
  const baseMinutes: Record<ServiceType, number> = {
    instant: 60,
    sameDay: 480,
    nextDay: 1440,
    onDemand: 120,
  };

  const dist = calculateDistance(pickupHub.lat, pickupHub.lng, deliveryHub.lat, deliveryHub.lng);
  const distFactor = serviceType === "nextDay" ? dist * 0.5 : dist * 2;
  const estimatedMinutes = Math.round(baseMinutes[serviceType] + distFactor);
  const eta = new Date(Date.now() + estimatedMinutes * 60 * 1000);

  return { estimatedMinutes, eta };
}
