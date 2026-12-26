import { type Order, type Rider, type Notification, type PriceBreakdown } from "@/lib/types";
import { generateSeedData } from "./seed";
import { checkServiceability, getAvailableServices, calculateDistance } from "@/features/orders/serviceability";
import { calculatePrice } from "@/features/orders/pricing";
import { transition } from "@/features/orders/state-machine";
import { findNearestAvailableRider, assignRider, releaseRider } from "@/features/riders/assignment";
import { simulateDeliveryJourney } from "@/features/riders/simulator";
import { onOrderStatusChange } from "@/features/notifications/service";
import { getHubForPincode } from "./seed/geography";

export interface JourneyStep {
  label: string;
  order: Order;
  rider?: Rider;
  notifications: Notification[];
  details?: Record<string, unknown>;
}

export function runDemoJourney(): JourneyStep[] {
  const seed = generateSeedData(99);
  const steps: JourneyStep[] = [];
  const notifications: Notification[] = [];

  const merchant = seed.merchants[0]!;
  const pickupPincode = "400069";
  const deliveryPincode = "400058";

  // Step 1: Check serviceability
  const svcResult = checkServiceability(pickupPincode, deliveryPincode, "instant", 10);
  if (!svcResult.serviceable) {
    throw new Error(`Route not serviceable: ${svcResult.reason}`);
  }

  const availableServices = getAvailableServices(pickupPincode, deliveryPincode, 10);

  // Step 2: Calculate price
  const pickupHub = getHubForPincode(pickupPincode)!;
  const deliveryHub = getHubForPincode(deliveryPincode)!;
  const distance = calculateDistance(pickupHub.lat, pickupHub.lng, deliveryHub.lat, deliveryHub.lng);
  const pricing: PriceBreakdown = calculatePrice({
    serviceType: "instant",
    distanceKm: distance,
    weightGrams: 800,
    codAmountPaise: 50000,
  });

  // Step 3: Create order
  const now = "2026-12-25T10:00:00.000Z";
  let order: Order = {
    id: "ORD-DEMO-001",
    awb: "SYN0000000001",
    merchantId: merchant.id,
    serviceType: "instant",
    status: "created",
    pickupAddress: {
      line1: "Shop 12, Andheri Market",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: pickupPincode,
      lat: 19.1197,
      lng: 72.8464,
    },
    deliveryAddress: {
      line1: "Flat 403, Sunrise Towers",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: deliveryPincode,
      lat: 19.1050,
      lng: 72.8370,
    },
    items: [
      { name: "Premium Face Serum", sku: "SKU-FS-001", quantity: 2, valuePaise: 149900 },
    ],
    weightGrams: 800,
    codAmountPaise: 50000,
    pricing,
    timeline: [],
    createdAt: now,
    updatedAt: now,
  };

  steps.push({
    label: "Order created",
    order: { ...order },
    notifications: [],
    details: { availableServices, pricing, distance: Math.round(distance * 100) / 100 },
  });

  // Step 4: Confirm order
  const confirmResult = transition(order, "confirmed", "system", "Order confirmed after payment");
  order = confirmResult.order;
  const confirmNotif = onOrderStatusChange(order, "created", "confirmed");
  if (confirmNotif) notifications.push(confirmNotif);

  steps.push({
    label: "Order confirmed",
    order: { ...order },
    notifications: [...notifications],
  });

  // Step 5: Assign rider
  const hubRiders = seed.riders.filter((r) => r.hubId === pickupHub.id);
  const availableRider = findNearestAvailableRider(
    hubRiders,
    pickupHub.id,
    { lat: order.pickupAddress.lat, lng: order.pickupAddress.lng },
  );
  if (!availableRider) throw new Error("No available rider found");

  const assignResult = assignRider(order, availableRider);
  order = assignResult.order;
  let rider = assignResult.rider;

  const assignNotif = onOrderStatusChange(order, "confirmed", "assigned");
  if (assignNotif) notifications.push(assignNotif);

  steps.push({
    label: "Rider assigned",
    order: { ...order },
    rider: { ...rider },
    notifications: [...notifications],
  });

  // Step 6: Simulate delivery journey (for location tracking)
  const simulation = simulateDeliveryJourney(order);

  // Step 7: Picked up
  const pickupResult = transition(order, "pickedUp", rider.id, "Package picked up with OTP verification");
  order = pickupResult.order;
  const pickupNotif = onOrderStatusChange(order, "assigned", "pickedUp");
  if (pickupNotif) notifications.push(pickupNotif);

  steps.push({
    label: "Package picked up",
    order: { ...order },
    rider: { ...rider },
    notifications: [...notifications],
    details: { simulationSteps: simulation.length },
  });

  // Step 8: In transit
  const transitResult = transition(order, "inTransit", rider.id, "In transit to delivery location");
  order = transitResult.order;

  steps.push({
    label: "In transit",
    order: { ...order },
    rider: { ...rider },
    notifications: [...notifications],
  });

  // Step 9: Out for delivery
  const ofdResult = transition(order, "outForDelivery", rider.id, "Out for delivery");
  order = ofdResult.order;

  steps.push({
    label: "Out for delivery",
    order: { ...order },
    rider: { ...rider },
    notifications: [...notifications],
  });

  // Step 10: Delivered
  const deliverResult = transition(order, "delivered", rider.id, "Package delivered to customer");
  order = deliverResult.order;
  const deliverNotif = onOrderStatusChange(order, "outForDelivery", "delivered");
  if (deliverNotif) notifications.push(deliverNotif);

  rider = releaseRider(rider);

  steps.push({
    label: "Delivered",
    order: { ...order },
    rider: { ...rider },
    notifications: [...notifications],
    details: {
      finalStatus: order.status,
      riderAvailable: rider.status === "available",
      totalNotifications: notifications.length,
      deliveriesToday: rider.deliveriesToday,
    },
  });

  return steps;
}
