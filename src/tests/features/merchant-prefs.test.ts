import { describe, it, expect, beforeEach } from "vitest";

const PREFS_KEY = "synegrow-merchant-prefs";

interface MerchantPrefs {
  defaultServiceType: string;
  defaultWeight: number;
  codEnabled: boolean;
  notifyOrderUpdates: boolean;
  notifyDeliveryAlerts: boolean;
  notifyDailyReport: boolean;
}

function loadPrefs(): MerchantPrefs {
  try {
    const stored = localStorage.getItem(PREFS_KEY);
    if (stored) return JSON.parse(stored) as MerchantPrefs;
  } catch {}
  return {
    defaultServiceType: "sameDay",
    defaultWeight: 500,
    codEnabled: true,
    notifyOrderUpdates: true,
    notifyDeliveryAlerts: true,
    notifyDailyReport: false,
  };
}

function savePrefs(prefs: MerchantPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
}

describe("Merchant preferences (localStorage)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns defaults when nothing stored", () => {
    const prefs = loadPrefs();
    expect(prefs.defaultServiceType).toBe("sameDay");
    expect(prefs.defaultWeight).toBe(500);
    expect(prefs.codEnabled).toBe(true);
    expect(prefs.notifyOrderUpdates).toBe(true);
    expect(prefs.notifyDailyReport).toBe(false);
  });

  it("saves and loads preferences", () => {
    const prefs: MerchantPrefs = {
      defaultServiceType: "instant",
      defaultWeight: 300,
      codEnabled: false,
      notifyOrderUpdates: false,
      notifyDeliveryAlerts: true,
      notifyDailyReport: true,
    };
    savePrefs(prefs);
    const loaded = loadPrefs();
    expect(loaded).toEqual(prefs);
  });

  it("persists across load calls", () => {
    savePrefs({
      defaultServiceType: "nextDay",
      defaultWeight: 1000,
      codEnabled: true,
      notifyOrderUpdates: true,
      notifyDeliveryAlerts: false,
      notifyDailyReport: false,
    });
    const first = loadPrefs();
    const second = loadPrefs();
    expect(first).toEqual(second);
    expect(first.defaultServiceType).toBe("nextDay");
  });

  it("handles corrupt localStorage gracefully", () => {
    localStorage.setItem(PREFS_KEY, "not-json{{{");
    const prefs = loadPrefs();
    expect(prefs.defaultServiceType).toBe("sameDay");
  });
});
