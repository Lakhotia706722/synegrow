import { type PriceBreakdown, type PricingRequest, SERVICE_CONFIGS } from "@/lib/types";

const COD_FEE_RATE = 0.02;
const COD_MINIMUMS: Record<string, number> = {
  instant: 2000,
  sameDay: 1500,
  nextDay: 1000,
};
const GST_RATE = 0.18;

export function calculatePrice(request: PricingRequest): PriceBreakdown {
  const config = SERVICE_CONFIGS[request.serviceType];
  const surge = request.surgeMultiplier ?? config.surgeMultiplier;

  const basePaise = config.basePricePaise;
  const rawDistance = Math.round(request.distanceKm * config.perKmPaise);
  const distancePaise = rawDistance;

  // Weight surcharge: per 500g over 500g
  const excessGrams = Math.max(0, request.weightGrams - 500);
  const surchargeUnits = Math.ceil(excessGrams / 500);
  const weightSurchargePaise = surchargeUnits * config.weightSurchargePaise;

  // Surge applies to base + distance
  const surgeBase = Math.round((basePaise + distancePaise) * (surge - 1));
  const surgePaise = Math.max(0, surgeBase);

  // COD fee
  let codFeePaise = 0;
  if (request.codAmountPaise && request.codAmountPaise > 0) {
    const minimum = COD_MINIMUMS[request.serviceType] ?? 0;
    if (minimum > 0) {
      const percentFee = Math.round(request.codAmountPaise * COD_FEE_RATE);
      codFeePaise = Math.max(percentFee, minimum);
    }
  }

  const subtotal = basePaise + distancePaise + weightSurchargePaise + surgePaise;
  const taxPaise = Math.round(subtotal * GST_RATE);
  const totalPaise = subtotal + taxPaise + codFeePaise;

  return {
    basePaise,
    distancePaise,
    weightSurchargePaise,
    codFeePaise,
    surgePaise,
    taxPaise,
    totalPaise,
  };
}
