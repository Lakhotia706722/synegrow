"use client";

import { create } from "zustand";
import { type User, type AuthSession } from "@/lib/types";
import {
  authenticate,
  registerUser,
  validateToken,
  getUserByToken,
} from "@/features/auth/service";

import { SESSION_STORAGE_KEY as STORAGE_KEY } from "@/lib/api/session";
const COOKIE_NAME = "session";

interface PersistedSession {
  user: User;
  token: string;
}

function setSessionCookie(token: string): void {
  document.cookie = `${COOKIE_NAME}=${token}; path=/; max-age=86400; SameSite=Lax`;
}

function clearSessionCookie(): void {
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
}

function persistToStorage(session: PersistedSession): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // localStorage unavailable
  }
}

function clearStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage unavailable
  }
}

function readFromStorage(): PersistedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedSession;
  } catch {
    return null;
  }
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthSession | null>;
  signup: (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: "merchant" | "rider";
  }) => Promise<AuthSession | null>;
  logout: () => void;
  setSession: (session: AuthSession) => void;
  checkSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,

  login: async (email, password) => {
    set({ isLoading: true });
    const session = await authenticate(email, password);
    if (session) {
      set({
        user: session.user,
        token: session.token,
        isAuthenticated: true,
        isLoading: false,
      });
      persistToStorage({ user: session.user, token: session.token });
      setSessionCookie(session.token);
      return session;
    }
    set({ isLoading: false });
    return null;
  },

  signup: async (data) => {
    set({ isLoading: true });
    const session = await registerUser(data);
    if (session) {
      set({
        user: session.user,
        token: session.token,
        isAuthenticated: true,
        isLoading: false,
      });
      persistToStorage({ user: session.user, token: session.token });
      setSessionCookie(session.token);
      return session;
    }
    set({ isLoading: false });
    return null;
  },

  logout: () => {
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
    });
    clearStorage();
    clearSessionCookie();
  },

  setSession: (session) => {
    set({
      user: session.user,
      token: session.token,
      isAuthenticated: true,
      isLoading: false,
    });
    persistToStorage({ user: session.user, token: session.token });
    setSessionCookie(session.token);
  },

  checkSession: async () => {
    const stored = readFromStorage();
    if (!stored?.token) {
      // A leftover cookie would make the proxy bounce /login back to the
      // role's area while the app has no session: drop it so sign-in shows.
      clearSessionCookie();
      set({ isLoading: false });
      return;
    }

    const decoded = validateToken(stored.token);
    if (!decoded) {
      clearStorage();
      clearSessionCookie();
      set({ isLoading: false });
      return;
    }

    const user = await getUserByToken(stored.token);
    if (user) {
      set({
        user,
        token: stored.token,
        isAuthenticated: true,
        isLoading: false,
      });
      setSessionCookie(stored.token);
    } else {
      clearStorage();
      clearSessionCookie();
      set({ isLoading: false });
    }
  },
}));
