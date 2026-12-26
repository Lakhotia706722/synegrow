"use client";

import { create } from "zustand";
import { type ServiceType, type Address, type OrderItem, type PriceBreakdown } from "@/lib/types";

export interface BookingCustomer {
  name: string;
  phone: string;
  email: string;
}

export interface BookingData {
  customer: BookingCustomer;
  pickupAddress: Partial<Address>;
  deliveryAddress: Partial<Address>;
  items: OrderItem[];
  weightGrams: number;
  dimensions?: { lengthCm: number; widthCm: number; heightCm: number };
  serviceType?: ServiceType;
  codAmountPaise?: number;
  isCod: boolean;
  pricing?: PriceBreakdown;
}

interface BookingStore {
  step: number;
  data: BookingData;
  setStep: (step: number) => void;
  updateData: (partial: Partial<BookingData>) => void;
  reset: () => void;
}

const STORAGE_KEY = "synegrow-booking";

function getInitialData(): BookingData {
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored) as BookingData;
    } catch {
      // ignore
    }
  }
  return defaultData();
}

function getInitialStep(): number {
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem(STORAGE_KEY + "-step");
      if (stored) return Number(stored);
    } catch {
      // ignore
    }
  }
  return 0;
}

function defaultData(): BookingData {
  return {
    customer: { name: "", phone: "", email: "" },
    pickupAddress: {},
    deliveryAddress: {},
    items: [{ name: "", sku: "", quantity: 1, valuePaise: 0 }],
    weightGrams: 500,
    isCod: false,
  };
}

function persist(data: BookingData, step: number) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorage.setItem(STORAGE_KEY + "-step", String(step));
  } catch {
    // ignore
  }
}

function clearStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY + "-step");
  } catch {
    // ignore
  }
}

export const useBookingStore = create<BookingStore>((set, get) => ({
  step: getInitialStep(),
  data: getInitialData(),
  setStep: (step) => {
    set({ step });
    persist(get().data, step);
  },
  updateData: (partial) => {
    const newData = { ...get().data, ...partial };
    set({ data: newData });
    persist(newData, get().step);
  },
  reset: () => {
    clearStorage();
    set({ step: 0, data: defaultData() });
  },
}));
