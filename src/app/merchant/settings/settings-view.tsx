"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/lib/api/client";
import { type Merchant, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { PINCODE_MAP, getHubForPincode } from "@/lib/mock/seed/geography";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/motion/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Save, Building2, MapPin, Settings, Bell } from "lucide-react";

const PREFS_KEY = "synegrow-merchant-prefs";

interface MerchantPrefs {
  defaultServiceType: ServiceType;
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

type Tab = "profile" | "address" | "preferences" | "notifications";

export default function MerchantSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const merchantId = user?.merchantId;
  const { toast } = useToast();

  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>("profile");

  // Editable form state
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("");
  const [gstin, setGstin] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Address
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [addressCity, setAddressCity] = useState("");
  const [addressState, setAddressState] = useState("");
  const [addressPin, setAddressPin] = useState("");

  // Preferences
  const [prefs, setPrefs] = useState<MerchantPrefs>(loadPrefs);

  useEffect(() => {
    if (!merchantId) return;
    let cancelled = false;
    (async () => {
      try {
        const m = await api.merchants.get(merchantId);
        if (cancelled) return;
        setMerchant(m);
        setBusinessName(m.businessName);
        setCategory(m.category);
        setGstin(m.gstin ?? "");
        setPhone(m.phone);
        setEmail(m.email);
        setAddressLine1(m.address.line1);
        setAddressLine2(m.address.line2 ?? "");
        setAddressCity(m.address.city);
        setAddressState(m.address.state);
        setAddressPin(m.address.pinCode);
      } catch {
        if (!cancelled) toast({ title: "Failed to load merchant data", variant: "destructive" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [merchantId, toast]);

  async function handleSaveProfile() {
    if (!merchantId) return;
    setSaving(true);
    try {
      await api.merchants.update(merchantId, {
        businessName,
        category,
        gstin: gstin || undefined,
        phone,
        email,
      });
      toast({ title: "Profile updated", variant: "success" });
    } catch (e) {
      toast({ title: "Save failed", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAddress() {
    if (!merchantId) return;

    if (!/^\d{6}$/.test(addressPin)) {
      toast({ title: "Invalid PIN code", variant: "destructive" });
      return;
    }

    const hub = getHubForPincode(addressPin);
    const entry = PINCODE_MAP.get(addressPin);

    setSaving(true);
    try {
      await api.merchants.update(merchantId, {
        address: {
          line1: addressLine1,
          line2: addressLine2 || undefined,
          city: entry?.city ?? addressCity,
          state: entry?.state ?? addressState,
          pinCode: addressPin,
          lat: hub?.lat ?? 0,
          lng: hub?.lng ?? 0,
        },
      });
      toast({ title: "Address updated", variant: "success" });
    } catch (e) {
      toast({ title: "Save failed", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  function handleSavePrefs() {
    savePrefs(prefs);
    toast({ title: "Preferences saved", variant: "success" });
  }

  function handleSaveNotifications() {
    savePrefs(prefs);
    toast({ title: "Notification settings saved", variant: "success" });
  }

  if (loading) {
    return (
      <PageContainer title="Settings" description="">
        <Skeleton className="h-64 w-full" />
      </PageContainer>
    );
  }

  const pinEntry = /^\d{6}$/.test(addressPin) ? PINCODE_MAP.get(addressPin) : undefined;

  const TABS: { id: Tab; label: string; icon: typeof Building2 }[] = [
    { id: "profile", label: "Business Profile", icon: Building2 },
    { id: "address", label: "Pickup Address", icon: MapPin },
    { id: "preferences", label: "Preferences", icon: Settings },
    { id: "notifications", label: "Notifications", icon: Bell },
  ];

  return (
    <PageContainer title="Settings" description={merchant?.businessName ?? ""}>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                tab === t.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "profile" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Business Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="biz-name">Business Name</Label>
                <Input id="biz-name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="biz-category">Category</Label>
                <Input id="biz-category" value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="biz-gstin">GSTIN</Label>
                <Input id="biz-gstin" value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="biz-phone">Phone</Label>
                <Input id="biz-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="biz-email">Email</Label>
                <Input id="biz-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <Button onClick={handleSaveProfile} disabled={saving}>
              <Save className="mr-1.5 size-4" />
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === "address" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Pickup Address</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Address Line 1</Label>
                <Input value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Label>Address Line 2</Label>
                <Input value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} />
              </div>
              <div>
                <Label>PIN Code</Label>
                <Input value={addressPin} onChange={(e) => { setAddressPin(e.target.value); const entry = PINCODE_MAP.get(e.target.value); if (entry) { setAddressCity(entry.city); setAddressState(entry.state); } }} maxLength={6} />
                {pinEntry && <p className="text-xs text-success mt-1">✓ {pinEntry.city}, {pinEntry.state}</p>}
                {addressPin.length === 6 && !pinEntry && <p className="text-xs text-danger mt-1">PIN not in service network</p>}
              </div>
              <div>
                <Label>City</Label>
                <Input value={addressCity} onChange={(e) => setAddressCity(e.target.value)} />
              </div>
              <div>
                <Label>State</Label>
                <Input value={addressState} onChange={(e) => setAddressState(e.target.value)} />
              </div>
            </div>
            <Button onClick={handleSaveAddress} disabled={saving}>
              <Save className="mr-1.5 size-4" />
              {saving ? "Saving..." : "Save Address"}
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === "preferences" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Default Preferences</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Default Service Type</Label>
              <select
                value={prefs.defaultServiceType}
                onChange={(e) => setPrefs({ ...prefs, defaultServiceType: e.target.value as ServiceType })}
                className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {(Object.keys(SERVICE_CONFIGS) as ServiceType[]).map((st) => (
                  <option key={st} value={st}>{SERVICE_CONFIGS[st].label}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="default-weight">Default Package Weight (grams)</Label>
              <Input
                id="default-weight"
                type="number"
                min={1}
                value={prefs.defaultWeight}
                onChange={(e) => setPrefs({ ...prefs, defaultWeight: Number(e.target.value) })}
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="cod-enabled"
                checked={prefs.codEnabled}
                onChange={(e) => setPrefs({ ...prefs, codEnabled: e.target.checked })}
                className="rounded"
              />
              <Label htmlFor="cod-enabled" className="cursor-pointer">Enable Cash on Delivery</Label>
            </div>
            <Separator />
            <Button onClick={handleSavePrefs}>
              <Save className="mr-1.5 size-4" />
              Save Preferences
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === "notifications" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Notification Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="notify-orders"
                  checked={prefs.notifyOrderUpdates}
                  onChange={(e) => setPrefs({ ...prefs, notifyOrderUpdates: e.target.checked })}
                  className="rounded"
                />
                <div>
                  <Label htmlFor="notify-orders" className="cursor-pointer">Order Updates</Label>
                  <p className="text-xs text-muted-foreground">Get notified when orders change status</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="notify-delivery"
                  checked={prefs.notifyDeliveryAlerts}
                  onChange={(e) => setPrefs({ ...prefs, notifyDeliveryAlerts: e.target.checked })}
                  className="rounded"
                />
                <div>
                  <Label htmlFor="notify-delivery" className="cursor-pointer">Delivery Alerts</Label>
                  <p className="text-xs text-muted-foreground">Alerts for failed deliveries and exceptions</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="notify-report"
                  checked={prefs.notifyDailyReport}
                  onChange={(e) => setPrefs({ ...prefs, notifyDailyReport: e.target.checked })}
                  className="rounded"
                />
                <div>
                  <Label htmlFor="notify-report" className="cursor-pointer">Daily Summary</Label>
                  <p className="text-xs text-muted-foreground">Receive a daily order and delivery summary</p>
                </div>
              </div>
            </div>
            <Separator />
            <Button onClick={handleSaveNotifications}>
              <Save className="mr-1.5 size-4" />
              Save Notifications
            </Button>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
