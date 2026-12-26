import { type ServiceType } from "./service";

export interface PriceBreakdown {
  basePaise: number;
  distancePaise: number;
  weightSurchargePaise: number;
  codFeePaise: number;
  surgePaise: number;
  taxPaise: number;
  totalPaise: number;
}

export interface PricingRequest {
  serviceType: ServiceType;
  distanceKm: number;
  weightGrams: number;
  codAmountPaise?: number;
  surgeMultiplier?: number;
}

export interface PricingResponse {
  breakdown: PriceBreakdown;
  serviceType: ServiceType;
  estimatedMinutes: number;
}
