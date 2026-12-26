import { type Order, SERVICE_CONFIGS } from "@/lib/types";

const FORMULA_PREFIX = /^[=+@\t\r]|^-(?!\d)/;

export function escapeCSVField(raw: string): string {
  // Neutralise spreadsheet formula injection before quoting.
  const field = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(field)) return `"${field.replace(/"/g, '""')}"`;
  return field;
}

export function toCSV(headers: string[], rows: Array<Array<string | number>>): string {
  const lines = [headers, ...rows].map((row) => row.map((cell) => escapeCSVField(String(cell))).join(","));
  return lines.join("\r\n");
}

export function downloadCSV(csv: string, filename: string): void {
  // BOM so Excel opens the ₹ symbol and Indian city names correctly.
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportToCSV(headers: string[], rows: Array<Array<string | number>>, filename: string): void {
  downloadCSV(toCSV(headers, rows), filename);
}

function rupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

export const ORDER_EXPORT_HEADERS = [
  "Order ID",
  "AWB",
  "Status",
  "Service",
  "Pickup City",
  "Delivery City",
  "Delivery PIN",
  "Weight (g)",
  "Shipping Charge (INR)",
  "GST (INR)",
  "Payment Mode",
  "COD Amount (INR)",
  "Created At",
];

export function ordersToCSVRows(orders: Order[]): string[][] {
  return orders.map((o) => {
    const cod = o.codAmountPaise !== undefined && o.codAmountPaise > 0;
    return [
      o.id,
      o.awb,
      o.status,
      SERVICE_CONFIGS[o.serviceType].label,
      o.pickupAddress.city,
      o.deliveryAddress.city,
      o.deliveryAddress.pinCode,
      String(o.weightGrams),
      rupees(o.pricing.totalPaise),
      rupees(o.pricing.taxPaise),
      cod ? "COD" : "Prepaid",
      cod ? rupees(o.codAmountPaise ?? 0) : "0.00",
      o.createdAt,
    ];
  });
}

export function exportFilename(prefix: string, now: Date = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `synegrow-${prefix}-${d}.csv`;
}
