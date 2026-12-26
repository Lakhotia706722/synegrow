import { type Address } from "./address";
import { type FailureReason, type OrderStatus } from "./order";
import { type ServiceType } from "./service";
import { type VehicleType, type RiderStatus } from "./rider";

/**
 * What a rider may see about one job. Built by `toRiderTaskView` from the order;
 * never contains pricing, item values, OTPs, the tracking token or the customer's email.
 */
export interface RiderTaskView {
  orderId: string;
  awb: string;
  status: OrderStatus;
  serviceType: ServiceType;
  /** `offer`: waiting for this rider to accept; `pickup`/`dropoff`: active; `done`: finished. */
  stage: "offer" | "pickup" | "dropoff" | "done";
  pickup: { businessName: string; address: Address };
  dropoff: {
    customerName: string;
    /** Masked, e.g. +91 98•••••210 */
    customerPhoneMasked: string;
    /** Full address while the job is active; city and PIN only once finished. */
    address: Address | Pick<Address, "city" | "state" | "pinCode">;
  };
  itemCount: number;
  weightGrams: number;
  codToCollectPaise?: number;
  promisedBy?: string;
  attempts: number;
  /** When this job was delivered, if it was. */
  deliveredAt?: string;
  /** The latest failed attempt on this job, for the rider who made it. */
  lastAttempt?: { at: string; reason: FailureReason; byYou: boolean };
  offerExpiresAt?: string;
  version: number;
  updatedAt: string;
}

/** Rider record as a merchant sees it: no phone, location or earnings. */
export interface RiderSummary {
  id: string;
  name: string;
  vehicleType: VehicleType;
  rating: number;
  status: RiderStatus;
}
