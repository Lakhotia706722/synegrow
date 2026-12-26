"use client";

import { create } from "zustand";
import {
  type OnboardingStep,
  type OnboardingData,
  ONBOARDING_STEPS,
  INITIAL_ONBOARDING_DATA,
} from "@/features/onboarding/types";

const STORAGE_KEY = "synegrow-onboarding";

interface OnboardingState {
  currentStep: OnboardingStep;
  data: OnboardingData;
  setStep: (step: OnboardingStep) => void;
  nextStep: () => void;
  prevStep: () => void;
  updateData: (partial: Partial<OnboardingData>) => void;
  reset: () => void;
  hydrate: () => void;
}

function persistState(step: OnboardingStep, data: OnboardingData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ step, data }));
  } catch {
    // localStorage unavailable
  }
}

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  currentStep: "business",
  data: { ...INITIAL_ONBOARDING_DATA },

  setStep: (step) => {
    set({ currentStep: step });
    persistState(step, get().data);
  },

  nextStep: () => {
    const idx = ONBOARDING_STEPS.indexOf(get().currentStep);
    if (idx < ONBOARDING_STEPS.length - 1) {
      const next = ONBOARDING_STEPS[idx + 1]!;
      set({ currentStep: next });
      persistState(next, get().data);
    }
  },

  prevStep: () => {
    const idx = ONBOARDING_STEPS.indexOf(get().currentStep);
    if (idx > 0) {
      const prev = ONBOARDING_STEPS[idx - 1]!;
      set({ currentStep: prev });
      persistState(prev, get().data);
    }
  },

  updateData: (partial) => {
    const newData = { ...get().data, ...partial };
    set({ data: newData });
    persistState(get().currentStep, newData);
  },

  reset: () => {
    set({ currentStep: "business", data: { ...INITIAL_ONBOARDING_DATA } });
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // localStorage unavailable
    }
  },

  hydrate: () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const { step, data } = JSON.parse(raw) as { step: OnboardingStep; data: OnboardingData };
      set({ currentStep: step, data });
    } catch {
      // corrupted state
    }
  },
}));
