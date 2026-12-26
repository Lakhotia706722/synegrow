import { type Order, SERVICE_CONFIGS } from "@/lib/types";

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export function generateLabelHTML(order: Order): string {
  const service = SERVICE_CONFIGS[order.serviceType];
  const totalWeight = order.weightGrams;
  const codText = order.codAmountPaise && order.codAmountPaise > 0
    ? `COD: ${formatPaise(order.codAmountPaise)}`
    : "PREPAID";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Shipping Label — ${order.awb}</title>
<style>
  @page { size: 4in 6in; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; padding: 8px; width: 4in; height: 6in; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px; }
  .brand { font-weight: bold; font-size: 14px; }
  .service { font-size: 10px; padding: 2px 6px; border: 1px solid #000; border-radius: 3px; }
  .awb-box { text-align: center; border: 2px solid #000; padding: 8px; margin-bottom: 8px; }
  .awb-text { font-size: 20px; font-weight: bold; letter-spacing: 2px; font-family: monospace; }
  .awb-label { font-size: 8px; color: #666; margin-top: 2px; }
  .address-row { display: flex; gap: 8px; margin-bottom: 8px; }
  .address-box { flex: 1; border: 1px solid #000; padding: 6px; border-radius: 3px; }
  .address-box h3 { font-size: 9px; text-transform: uppercase; color: #666; margin-bottom: 4px; }
  .address-box p { font-size: 10px; line-height: 1.4; }
  .details { display: flex; gap: 8px; margin-bottom: 8px; }
  .detail-box { flex: 1; border: 1px solid #ccc; padding: 4px 6px; border-radius: 3px; text-align: center; }
  .detail-box .label { font-size: 8px; color: #666; }
  .detail-box .value { font-size: 11px; font-weight: bold; }
  .items { border: 1px solid #ccc; padding: 6px; border-radius: 3px; margin-bottom: 8px; }
  .items h3 { font-size: 9px; text-transform: uppercase; color: #666; margin-bottom: 4px; }
  .items table { width: 100%; font-size: 9px; border-collapse: collapse; }
  .items td { padding: 2px 0; }
  .footer { text-align: center; font-size: 8px; color: #666; border-top: 1px solid #ccc; padding-top: 4px; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
  <div class="header">
    <span class="brand">SYNEGROW INSTANT</span>
    <span class="service">${service.label}</span>
  </div>

  <div class="awb-box">
    <div class="awb-text">${order.awb}</div>
    <div class="awb-label">AWB / TRACKING NUMBER</div>
  </div>

  <div class="address-row">
    <div class="address-box">
      <h3>From (Pickup)</h3>
      <p>
        ${order.pickupAddress.line1}<br/>
        ${order.pickupAddress.line2 ? order.pickupAddress.line2 + "<br/>" : ""}
        ${order.pickupAddress.city}, ${order.pickupAddress.state}<br/>
        <strong>${order.pickupAddress.pinCode}</strong>
      </p>
    </div>
    <div class="address-box">
      <h3>To (Delivery)</h3>
      <p>
        ${order.deliveryAddress.line1}<br/>
        ${order.deliveryAddress.line2 ? order.deliveryAddress.line2 + "<br/>" : ""}
        ${order.deliveryAddress.city}, ${order.deliveryAddress.state}<br/>
        <strong>${order.deliveryAddress.pinCode}</strong>
      </p>
    </div>
  </div>

  <div class="details">
    <div class="detail-box">
      <div class="label">ORDER ID</div>
      <div class="value">${order.id}</div>
    </div>
    <div class="detail-box">
      <div class="label">WEIGHT</div>
      <div class="value">${totalWeight}g</div>
    </div>
    <div class="detail-box">
      <div class="label">PAYMENT</div>
      <div class="value">${codText}</div>
    </div>
    <div class="detail-box">
      <div class="label">TOTAL</div>
      <div class="value">${formatPaise(order.pricing.totalPaise)}</div>
    </div>
  </div>

  <div class="items">
    <h3>Items (${order.items.length})</h3>
    <table>
      ${order.items.map((item) => `<tr><td>${item.name}</td><td style="text-align:center">${item.quantity}x</td><td style="text-align:right">${item.sku}</td></tr>`).join("")}
    </table>
  </div>

  <div class="footer">
    Synegrow Instant · Premium Logistics · synegrow.com
  </div>
</body>
</html>`;
}
