"use client";

import { useCallback } from "react";
import { create } from "zustand";

export type ToastVariant = "default" | "success" | "warning" | "destructive";

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastStore {
  toasts: Toast[];
  add: (toast: Omit<Toast, "id">) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

let counter = 0;

const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  add: (t) => {
    const id = `toast-${++counter}`;
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    return id;
  },
  dismiss: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}));

export function useToast() {
  const toasts = useToastStore((s) => s.toasts);
  const add = useToastStore((s) => s.add);
  const dismiss = useToastStore((s) => s.dismiss);

  // Stable across renders: pages list `toast` as an effect dependency, and a new
  // function on every render re-ran their data loading on every state change.
  const toast = useCallback(
    (opts: { title: string; description?: string; variant?: ToastVariant }) => {
      const id = add({ variant: "default", ...opts });
      setTimeout(() => dismiss(id), 5000);
      return id;
    },
    [add, dismiss],
  );

  return { toasts, toast, dismiss };
}
