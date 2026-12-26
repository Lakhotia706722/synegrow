export type ServiceType = "instant" | "sameDay" | "nextDay" | "onDemand";

export interface ServiceConfig {
  type: ServiceType;
  label: string;
  maxDistanceKm: number;
  cutoffHour?: number;
  basePricePaise: number;
  perKmPaise: number;
  weightSurchargePaise: number;
  surgeMultiplier: number;
  estimatedMinutes: number;
}

export const SERVICE_CONFIGS: Record<ServiceType, ServiceConfig> = {
  instant: {
    type: "instant",
    label: "60-Minute Delivery",
    maxDistanceKm: 5,
    basePricePaise: 4900,
    perKmPaise: 1200,
    weightSurchargePaise: 500,
    surgeMultiplier: 1.0,
    estimatedMinutes: 60,
  },
  sameDay: {
    type: "sameDay",
    label: "Same-Day Delivery",
    maxDistanceKm: 50,
    cutoffHour: 13,
    basePricePaise: 3900,
    perKmPaise: 800,
    weightSurchargePaise: 400,
    surgeMultiplier: 1.0,
    estimatedMinutes: 480,
  },
  nextDay: {
    type: "nextDay",
    label: "Next-Day Delivery",
    maxDistanceKm: 2000,
    basePricePaise: 2900,
    perKmPaise: 500,
    weightSurchargePaise: 300,
    surgeMultiplier: 1.0,
    estimatedMinutes: 1440,
  },
  onDemand: {
    type: "onDemand",
    label: "On-Demand Courier",
    maxDistanceKm: 30,
    basePricePaise: 5900,
    perKmPaise: 1500,
    weightSurchargePaise: 600,
    surgeMultiplier: 1.0,
    estimatedMinutes: 120,
  },
};
