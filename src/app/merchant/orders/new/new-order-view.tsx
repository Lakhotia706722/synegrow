"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth";
import { useBookingStore, type BookingCustomer, type BookingData } from "@/stores/booking";
import { api } from "@/lib/api/client";
import { customerSchema, normalizeIndianPhone, type CustomerInput } from "@/lib/validations/order";
import { type ServiceType, type Address, type OrderItem, SERVICE_CONFIGS, type PriceBreakdown } from "@/lib/types";
import { PINCODE_MAP, getHubForPincode } from "@/lib/mock/seed/geography";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, ArrowRight, Plus, Trash2, Check, Loader2, Package, MapPin, Truck, CreditCard, ClipboardCheck,
  User, Navigation, ShieldCheck, IndianRupee, Wallet, Banknote, PartyPopper, Zap, Clock, CalendarDays, Bike,
  type LucideIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useReducedMotion } from "@/lib/animations";
import { AnimatedCheck, RoutePath, TIER_TONES } from "@/components/visuals";
import { cn } from "@/lib/utils";

const STEPS = [
  "Customer", "Pickup", "Delivery", "Package",
  "Serviceability", "Service", "Pricing", "Payment", "Review", "Confirmation",
] as const;

type StepName = (typeof STEPS)[number];

const STEP_ICONS: Record<StepName, LucideIcon> = {
  Customer: User,
  Pickup: MapPin,
  Delivery: Navigation,
  Package: Package,
  Serviceability: ShieldCheck,
  Service: Truck,
  Pricing: IndianRupee,
  Payment: CreditCard,
  Review: ClipboardCheck,
  Confirmation: PartyPopper,
};

const SERVICE_ICONS: Record<ServiceType, LucideIcon> = {
  instant: Zap,
  sameDay: Clock,
  nextDay: CalendarDays,
  onDemand: Bike,
};

/** Decorative heading for a step: tinted icon tile and the step title. */
function StepHeading({ icon: Icon, title, tone = "text-primary bg-surface-indigo" }: { icon: LucideIcon; title: string; tone?: string }) {
  return (
    <h3 className="flex items-center gap-3 text-lg font-heading font-medium">
      <span aria-hidden="true" className={cn("flex size-9 items-center justify-center rounded-xl border border-current/15", tone)}>
        <Icon className="size-4.5" />
      </span>
      {title}
    </h3>
  );
}

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
}

export default function NewOrderPage() {
  const reducedMotion = useReducedMotion();
  const stepperRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const { toast } = useToast();
  const user = useAuthStore((s) => s.user);
  const merchantId = user?.merchantId;

  const { step, data, setStep, updateData, reset } = useBookingStore();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  // Serviceability results
  const [availableServices, setAvailableServices] = useState<ServiceType[]>([]);
  const [serviceCheckDone, setServiceCheckDone] = useState(false);

  // Created order
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [createdAwb, setCreatedAwb] = useState<string | null>(null);

  // Pre-fill pickup address from merchant on first mount
  useEffect(() => {
    if (merchantId && !data.pickupAddress.line1) {
      api.merchants.get(merchantId).then((merchant) => {
        updateData({ pickupAddress: { ...merchant.address } });
      }).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchantId]);

  function validateStep(): boolean {
    const errs: Record<string, string> = {};

    switch (STEPS[step]) {
      case "Customer": {
        // Same rules the API applies when the order is created.
        const parsed = customerSchema.safeParse(toCustomerInput(data.customer));
        if (!parsed.success) {
          for (const issue of parsed.error.issues) {
            const field = String(issue.path[0] ?? "name");
            errs[field] ??= field === "phone" ? "Enter a 10-digit Indian mobile number" : issue.message;
          }
        }
        break;
      }
      case "Pickup": {
        if (!data.pickupAddress.line1?.trim()) errs.line1 = "Address line 1 is required";
        if (!data.pickupAddress.city?.trim()) errs.city = "City is required";
        if (!data.pickupAddress.state?.trim()) errs.state = "State is required";
        if (!data.pickupAddress.pinCode || !/^\d{6}$/.test(data.pickupAddress.pinCode)) errs.pinCode = "Valid 6-digit PIN required";
        else if (!PINCODE_MAP.has(data.pickupAddress.pinCode)) errs.pinCode = "PIN code not in service network";
        break;
      }
      case "Delivery": {
        if (!data.deliveryAddress.line1?.trim()) errs.line1 = "Address line 1 is required";
        if (!data.deliveryAddress.city?.trim()) errs.city = "City is required";
        if (!data.deliveryAddress.state?.trim()) errs.state = "State is required";
        if (!data.deliveryAddress.pinCode || !/^\d{6}$/.test(data.deliveryAddress.pinCode)) errs.pinCode = "Valid 6-digit PIN required";
        else if (!PINCODE_MAP.has(data.deliveryAddress.pinCode)) errs.pinCode = "PIN code not in service network";
        break;
      }
      case "Package": {
        if (data.items.length === 0) errs.items = "At least one item required";
        data.items.forEach((item, i) => {
          if (!item.name.trim()) errs[`item_${i}_name`] = "Name required";
          if (!item.sku.trim()) errs[`item_${i}_sku`] = "SKU required";
          if (item.quantity < 1) errs[`item_${i}_qty`] = "Qty must be ≥ 1";
        });
        if (data.weightGrams <= 0) errs.weight = "Weight must be positive";
        break;
      }
      case "Serviceability": {
        if (!serviceCheckDone) errs.check = "Run serviceability check first";
        else if (availableServices.length === 0) errs.check = "No services available for this route";
        break;
      }
      case "Service": {
        if (!data.serviceType) errs.service = "Select a delivery service";
        break;
      }
      case "Payment": {
        if (data.isCod && (!data.codAmountPaise || data.codAmountPaise <= 0)) {
          errs.cod = "Enter COD amount";
        }
        break;
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function goNext() {
    if (validateStep()) {
      setStep(step + 1);
      setErrors({});
    }
  }

  function goBack() {
    if (step > 0) {
      setStep(step - 1);
      setErrors({});
    }
  }

  function goToStep(target: number) {
    if (target < step) {
      setStep(target);
      setErrors({});
    }
  }

  async function runServiceabilityCheck() {
    const pickup = data.pickupAddress.pinCode;
    const delivery = data.deliveryAddress.pinCode;
    if (!pickup || !delivery) return;

    setLoading(true);
    try {
      const services: ServiceType[] = [];
      for (const st of ["instant", "sameDay", "nextDay", "onDemand"] as ServiceType[]) {
        try {
          const result = await api.orders.checkServiceability({
            pickupPincode: pickup,
            deliveryPincode: delivery,
            serviceType: st,
          });
          if (result.serviceable) services.push(st);
        } catch {
          // not serviceable
        }
      }
      setAvailableServices(services);
      setServiceCheckDone(true);
    } finally {
      setLoading(false);
    }
  }

  async function calculatePricing() {
    if (!data.serviceType || !data.pickupAddress.pinCode || !data.deliveryAddress.pinCode) return;

    setLoading(true);
    try {
      const pickupHub = getHubForPincode(data.pickupAddress.pinCode);
      const deliveryHub = getHubForPincode(data.deliveryAddress.pinCode);
      if (!pickupHub || !deliveryHub) return;

      const result = await api.orders.calculatePrice({
        serviceType: data.serviceType,
        distanceKm: 5,
        weightGrams: data.weightGrams,
        codAmountPaise: data.isCod ? data.codAmountPaise : undefined,
      });
      updateData({ pricing: result.breakdown });
    } catch (e) {
      toast({ title: "Pricing error", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function createOrder() {
    if (!merchantId) return;

    const rawPickup = data.pickupAddress as Address;
    const rawDelivery = data.deliveryAddress as Address;

    const pickup = rawPickup.lat === undefined
      ? { ...rawPickup, ...(getHubForPincode(rawPickup.pinCode) ?? {}) }
      : rawPickup;
    const delivery = rawDelivery.lat === undefined
      ? { ...rawDelivery, ...(getHubForPincode(rawDelivery.pinCode) ?? {}) }
      : rawDelivery;

    setLoading(true);
    try {
      const order = await api.orders.create({
        merchantId,
        serviceType: data.serviceType!,
        customer: toCustomerInput(data.customer),
        pickupAddress: pickup,
        deliveryAddress: delivery,
        items: data.items,
        weightGrams: data.weightGrams,
        dimensions: data.dimensions,
        codAmountPaise: data.isCod ? data.codAmountPaise : undefined,
      });
      setCreatedOrderId(order.id);
      setCreatedAwb(order.awb);
      setStep(9);
      toast({ title: "Order created!", description: `Order ${order.id} has been placed.`, variant: "success" });
    } catch (e) {
      toast({ title: "Order creation failed", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  function renderStep() {
    switch (STEPS[step]) {
      case "Customer": return <CustomerStep customer={data.customer} onChange={(c) => updateData({ customer: c })} errors={errors} />;
      case "Pickup": return <AddressStep label="Pickup" address={data.pickupAddress} onChange={(a) => updateData({ pickupAddress: a })} errors={errors} />;
      case "Delivery": return <AddressStep label="Delivery" address={data.deliveryAddress} onChange={(a) => updateData({ deliveryAddress: a })} errors={errors} />;
      case "Package": return <PackageStep items={data.items} weightGrams={data.weightGrams} dimensions={data.dimensions} onChange={updateData} errors={errors} />;
      case "Serviceability": return <ServiceabilityStep available={availableServices} done={serviceCheckDone} loading={loading} onCheck={runServiceabilityCheck} errors={errors} />;
      case "Service": return <ServiceSelectionStep available={availableServices} selected={data.serviceType} onSelect={(st) => updateData({ serviceType: st })} errors={errors} />;
      case "Pricing": return <PricingStep pricing={data.pricing} loading={loading} onCalculate={calculatePricing} />;
      case "Payment": return <PaymentStep isCod={data.isCod} codAmountPaise={data.codAmountPaise} onChange={updateData} errors={errors} />;
      case "Review": return <ReviewStep data={data} onEdit={goToStep} />;
      case "Confirmation": return <ConfirmationStep orderId={createdOrderId} awb={createdAwb} onCreateAnother={() => { reset(); setCreatedOrderId(null); setCreatedAwb(null); }} />;
      default: return null;
    }
  }

  const isLastContentStep = step === 8;
  const reduced = reducedMotion;

  // Keep the current step visible in the horizontally scrolling stepper (mobile).
  useEffect(() => {
    const nav = stepperRef.current;
    const item = nav?.querySelectorAll("li")[step];
    if (!nav || !item) return;
    nav.scrollTo({ left: item.offsetLeft - nav.clientWidth / 2 + item.clientWidth / 2, behavior: reduced ? "auto" : "smooth" });
  }, [step, reduced]);
  const isConfirmation = step === 9;

  return (
    <PageContainer title="Create Order" description="New delivery booking">
      <button onClick={() => router.push("/merchant/orders")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2">
        <ArrowLeft className="size-3" />
        Back to Orders
      </button>

      {/* Step indicator */}
      {!isConfirmation && (
        <nav ref={stepperRef} aria-label="Booking steps" className="relative -mx-1 overflow-x-auto px-1 pb-2">
          <ol className="flex min-w-max items-start">
            {STEPS.map((s, i) => {
              const Icon = STEP_ICONS[s];
              const done = i < step;
              const current = i === step;
              return (
                <li key={s} className="relative flex w-16 flex-col items-center sm:w-20">
                  {i > 0 && (
                    <span aria-hidden="true" className="absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2 overflow-hidden rounded-full bg-border">
                      <span
                        className="block h-full origin-left bg-brand-gradient transition-transform duration-500 ease-out motion-reduce:transition-none"
                        style={{ transform: `scaleX(${i <= step ? 1 : 0})` }}
                      />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => goToStep(i)}
                    disabled={i >= step}
                    aria-current={current ? "step" : undefined}
                    className={cn(
                      "relative z-10 flex size-8 items-center justify-center rounded-full border-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
                      current && "border-transparent bg-brand-gradient text-primary-foreground shadow-[0_0_18px_var(--glow-primary)]",
                      done && "cursor-pointer border-success bg-success text-success-foreground hover:brightness-110",
                      !current && !done && "border-border bg-card text-muted-foreground",
                    )}
                  >
                    {current && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-primary/40 animate-pulse-ring" />}
                    {done ? <Check className="size-4" aria-hidden="true" /> : <Icon className="size-3.5" aria-hidden="true" />}
                    <span className="sr-only">{s}</span>
                  </button>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 text-[10px] font-medium whitespace-nowrap",
                      current ? "text-primary" : done ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {s}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <Card className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-muted">
          <div
            className="h-full origin-left bg-brand-gradient transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${Math.min(1, (step + 1) / 9)})` }}
          />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-[radial-gradient(circle,var(--glow-primary),transparent_70%)] opacity-60" />
        <CardContent className="relative p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={reduced ? false : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 1 } : { opacity: 0, x: -12 }}
              transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
            >
              {renderStep()}
            </motion.div>
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Navigation */}
      {!isConfirmation && (
        <div className="flex justify-between">
          <Button variant="outline" onClick={goBack} disabled={step === 0}>
            <ArrowLeft className="mr-1.5 size-4" />
            Back
          </Button>
          {isLastContentStep ? (
            <Button onClick={createOrder} disabled={loading}>
              {loading && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              <Check className="mr-1.5 size-4" />
              Place Order
            </Button>
          ) : (
            <Button onClick={goNext}>
              Next
              <ArrowRight className="ml-1.5 size-4" />
            </Button>
          )}
        </div>
      )}
    </PageContainer>
  );
}

// --- Step Components ---

/** Booking-form customer → API shape: trimmed, phone as +91XXXXXXXXXX, empty email left out. */
function toCustomerInput(c: BookingCustomer): CustomerInput {
  const email = c.email.trim();
  return { name: c.name.trim(), phone: normalizeIndianPhone(c.phone), ...(email ? { email } : {}) };
}

function CustomerStep({ customer, onChange, errors }: { customer: BookingCustomer; onChange: (c: BookingCustomer) => void; errors: Record<string, string> }) {
  return (
    <div className="space-y-4">
      <StepHeading icon={User} title="Customer Details" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="cust-name">Recipient Name *</Label>
          <Input id="cust-name" value={customer.name} onChange={(e) => onChange({ ...customer, name: e.target.value })} placeholder="Full name" aria-invalid={!!errors.name} />
          {errors.name && <p className="text-xs text-danger mt-1">{errors.name}</p>}
        </div>
        <div>
          <Label htmlFor="cust-phone">Phone *</Label>
          <Input id="cust-phone" value={customer.phone} onChange={(e) => onChange({ ...customer, phone: e.target.value })} placeholder="+919876543210" aria-invalid={!!errors.phone} />
          {errors.phone && <p className="text-xs text-danger mt-1">{errors.phone}</p>}
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="cust-email">Email (optional)</Label>
          <Input id="cust-email" type="email" value={customer.email} onChange={(e) => onChange({ ...customer, email: e.target.value })} placeholder="customer@example.com" />
        </div>
      </div>
    </div>
  );
}

function AddressStep({ label, address, onChange, errors }: { label: string; address: Partial<Address>; onChange: (a: Partial<Address>) => void; errors: Record<string, string> }) {
  const pinEntry = address.pinCode && /^\d{6}$/.test(address.pinCode) ? PINCODE_MAP.get(address.pinCode) : undefined;

  function handlePinChange(pin: string) {
    const entry = PINCODE_MAP.get(pin);
    if (entry) {
      const hub = getHubForPincode(pin);
      onChange({
        ...address,
        pinCode: pin,
        city: entry.city,
        state: entry.state,
        lat: hub?.lat ?? 0,
        lng: hub?.lng ?? 0,
      });
    } else {
      onChange({ ...address, pinCode: pin });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StepHeading
          icon={label === "Pickup" ? MapPin : Navigation}
          title={`${label} Address`}
          tone={label === "Pickup" ? "text-primary bg-surface-indigo" : "text-success bg-surface-success"}
        />
        <div aria-hidden="true" className="relative hidden h-14 w-56 overflow-hidden rounded-xl border border-border/60 bg-grid bg-background/40 sm:block">
          <RoutePath variant="arc" highlight={label === "Pickup" ? "start" : "end"} rider={false} className="absolute inset-0 h-full w-full" />
          <span className="absolute bottom-1 left-2 text-[9px] font-medium text-primary">Pickup</span>
          <span className="absolute right-2 bottom-1 text-[9px] font-medium text-success">Drop-off</span>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor={`${label}-line1`}>Address Line 1 *</Label>
          <Input id={`${label}-line1`} value={address.line1 ?? ""} onChange={(e) => onChange({ ...address, line1: e.target.value })} placeholder="Building, street" aria-invalid={!!errors.line1} />
          {errors.line1 && <p className="text-xs text-danger mt-1">{errors.line1}</p>}
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor={`${label}-line2`}>Address Line 2</Label>
          <Input id={`${label}-line2`} value={address.line2 ?? ""} onChange={(e) => onChange({ ...address, line2: e.target.value })} placeholder="Area, landmark" />
        </div>
        <div>
          <Label htmlFor={`${label}-pin`}>PIN Code *</Label>
          <Input id={`${label}-pin`} value={address.pinCode ?? ""} onChange={(e) => handlePinChange(e.target.value)} placeholder="400001" maxLength={6} aria-invalid={!!errors.pinCode} />
          {errors.pinCode && <p className="text-xs text-danger mt-1">{errors.pinCode}</p>}
          {pinEntry && (
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-surface-success px-2 py-0.5 text-xs text-success">
              <Check className="size-3" aria-hidden="true" /> {pinEntry.city}, {pinEntry.state}
            </p>
          )}
        </div>
        <div>
          <Label htmlFor={`${label}-city`}>City *</Label>
          <Input id={`${label}-city`} value={address.city ?? ""} onChange={(e) => onChange({ ...address, city: e.target.value })} aria-invalid={!!errors.city} />
          {errors.city && <p className="text-xs text-danger mt-1">{errors.city}</p>}
        </div>
        <div>
          <Label htmlFor={`${label}-state`}>State *</Label>
          <Input id={`${label}-state`} value={address.state ?? ""} onChange={(e) => onChange({ ...address, state: e.target.value })} aria-invalid={!!errors.state} />
          {errors.state && <p className="text-xs text-danger mt-1">{errors.state}</p>}
        </div>
      </div>
    </div>
  );
}

function PackageStep({
  items, weightGrams, dimensions, onChange, errors,
}: {
  items: OrderItem[];
  weightGrams: number;
  dimensions?: { lengthCm: number; widthCm: number; heightCm: number };
  onChange: (d: Partial<{ items: OrderItem[]; weightGrams: number; dimensions?: { lengthCm: number; widthCm: number; heightCm: number } }>) => void;
  errors: Record<string, string>;
}) {
  function updateItem(index: number, field: keyof OrderItem, value: string | number) {
    const updated = [...items];
    updated[index] = { ...updated[index]!, [field]: value };
    onChange({ items: updated });
  }

  function addItem() {
    onChange({ items: [...items, { name: "", sku: "", quantity: 1, valuePaise: 0 }] });
  }

  function removeItem(index: number) {
    if (items.length <= 1) return;
    onChange({ items: items.filter((_, i) => i !== index) });
  }

  return (
    <div className="space-y-4">
      <StepHeading icon={Package} title="Package Details" tone="text-violet bg-surface-violet" />

      {items.map((item, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-5 items-end rounded-xl border border-border bg-gradient-to-r from-surface-violet to-transparent p-3">
          <div className="sm:col-span-2">
            <Label>Item Name *</Label>
            <Input value={item.name} onChange={(e) => updateItem(i, "name", e.target.value)} placeholder="Product name" aria-invalid={!!errors[`item_${i}_name`]} />
            {errors[`item_${i}_name`] && <p className="text-xs text-danger mt-1">{errors[`item_${i}_name`]}</p>}
          </div>
          <div>
            <Label>SKU *</Label>
            <Input value={item.sku} onChange={(e) => updateItem(i, "sku", e.target.value)} placeholder="SKU-001" aria-invalid={!!errors[`item_${i}_sku`]} />
          </div>
          <div>
            <Label>Qty</Label>
            <Input type="number" min={1} value={item.quantity} onChange={(e) => updateItem(i, "quantity", Number(e.target.value))} />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label>Value (₹)</Label>
              <Input type="number" min={0} value={item.valuePaise / 100} onChange={(e) => updateItem(i, "valuePaise", Math.round(Number(e.target.value) * 100))} />
            </div>
            {items.length > 1 && (
              <Button variant="ghost" size="sm" onClick={() => removeItem(i)}>
                <Trash2 className="size-4 text-danger" />
              </Button>
            )}
          </div>
        </div>
      ))}

      <Button variant="outline" size="sm" onClick={addItem}>
        <Plus className="mr-1.5 size-4" />
        Add Item
      </Button>
      {errors.items && <p className="text-xs text-danger">{errors.items}</p>}

      <Separator />

      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <Label htmlFor="weight">Total Weight (grams) *</Label>
          <Input id="weight" type="number" min={1} value={weightGrams} onChange={(e) => onChange({ weightGrams: Number(e.target.value) })} aria-invalid={!!errors.weight} />
          {errors.weight && <p className="text-xs text-danger mt-1">{errors.weight}</p>}
        </div>
        <div>
          <Label>Length (cm)</Label>
          <Input type="number" min={0} value={dimensions?.lengthCm ?? ""} onChange={(e) => {
            const v = Number(e.target.value);
            onChange({ dimensions: { lengthCm: v, widthCm: dimensions?.widthCm ?? 0, heightCm: dimensions?.heightCm ?? 0 } });
          }} />
        </div>
        <div>
          <Label>Width (cm)</Label>
          <Input type="number" min={0} value={dimensions?.widthCm ?? ""} onChange={(e) => {
            const v = Number(e.target.value);
            onChange({ dimensions: { lengthCm: dimensions?.lengthCm ?? 0, widthCm: v, heightCm: dimensions?.heightCm ?? 0 } });
          }} />
        </div>
        <div>
          <Label>Height (cm)</Label>
          <Input type="number" min={0} value={dimensions?.heightCm ?? ""} onChange={(e) => {
            const v = Number(e.target.value);
            onChange({ dimensions: { lengthCm: dimensions?.lengthCm ?? 0, widthCm: dimensions?.widthCm ?? 0, heightCm: v } });
          }} />
        </div>
      </div>
    </div>
  );
}

function ServiceabilityStep({ available, done, loading, onCheck, errors }: { available: ServiceType[]; done: boolean; loading: boolean; onCheck: () => void; errors: Record<string, string> }) {
  return (
    <div className="space-y-4">
      <StepHeading icon={ShieldCheck} title="Serviceability Check" tone="text-electric bg-surface-electric" />
      <p className="text-sm text-muted-foreground">Check which delivery services are available for this route.</p>
      <Button onClick={onCheck} disabled={loading}>
        {loading && <Loader2 className="mr-1.5 size-4 animate-spin" />}
        {done ? "Re-check" : "Check Serviceability"}
      </Button>
      {done && (
        <div className="space-y-2">
          {available.length === 0 ? (
            <p className="text-sm text-danger">No services available for this route. Try different addresses.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {(["instant", "sameDay", "nextDay", "onDemand"] as ServiceType[]).map((st) => {
                const isAvail = available.includes(st);
                const config = SERVICE_CONFIGS[st];
                return (
                  <div key={st} className={cn("rounded-xl border p-3 transition-colors", isAvail ? cn(TIER_TONES[st].border, TIER_TONES[st].surface) : "border-muted opacity-50")}>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <span aria-hidden="true" className={cn("size-2 rounded-full", isAvail ? TIER_TONES[st].solid : "bg-muted-foreground")} />
                        {config.label}
                      </span>
                      <Badge variant={isAvail ? "success" : "outline"} className="text-[10px]">
                        {isAvail ? "Available" : "Unavailable"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">~{config.estimatedMinutes} min · From {formatPaise(config.basePricePaise)}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {errors.check && <p className="text-xs text-danger">{errors.check}</p>}
    </div>
  );
}

function ServiceSelectionStep({ available, selected, onSelect, errors }: { available: ServiceType[]; selected?: ServiceType; onSelect: (st: ServiceType) => void; errors: Record<string, string> }) {
  return (
    <div className="space-y-4">
      <StepHeading icon={Truck} title="Select Delivery Service" />
      <div className="grid gap-3 sm:grid-cols-2">
        {available.map((st) => {
          const config = SERVICE_CONFIGS[st];
          const isSelected = selected === st;
          const tone = TIER_TONES[st];
          const Icon = SERVICE_ICONS[st];
          return (
            <button
              key={st}
              onClick={() => onSelect(st)}
              aria-pressed={isSelected}
              className={cn(
                "group relative overflow-hidden text-left rounded-xl border-2 p-4 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? cn("border-transparent ring-2", tone.ring, "shadow-[0_16px_36px_-20px_var(--glow-primary)]")
                  : cn("border-border", "hover:border-primary/30"),
              )}
            >
              <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0 transition-opacity duration-200", tone.surface, isSelected ? "opacity-100" : "opacity-40 group-hover:opacity-70")} />
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className={cn("flex size-8 items-center justify-center rounded-lg border border-current/20 bg-background/60", tone.text)}>
                    <Icon className="size-4" />
                  </span>
                  <span className="font-medium">{config.label}</span>
                </span>
                {isSelected && (
                  <span className={cn("flex size-6 items-center justify-center rounded-full border border-current/30 bg-background", tone.text)}>
                    <Check className="size-3.5" />
                  </span>
                )}
              </div>
              <p className="relative text-xs text-muted-foreground mt-2">
                ~{config.estimatedMinutes < 60 ? `${config.estimatedMinutes} min` : `${Math.round(config.estimatedMinutes / 60)} hours`}
              </p>
              <p className="relative text-sm font-medium mt-2">From <span className={cn("font-heading font-semibold", tone.text)}>{formatPaise(config.basePricePaise)}</span></p>
            </button>
          );
        })}
      </div>
      {errors.service && <p className="text-xs text-danger">{errors.service}</p>}
    </div>
  );
}

function PricingStep({ pricing, loading, onCalculate }: { pricing?: PriceBreakdown; loading: boolean; onCalculate: () => void }) {
  useEffect(() => {
    if (!pricing) onCalculate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <StepHeading icon={IndianRupee} title="Price Calculation" tone="text-success bg-surface-success" />
      {loading ? (
        <p className="text-sm text-muted-foreground">Calculating...</p>
      ) : pricing ? (
        <div className="max-w-sm space-y-2 rounded-xl border border-border bg-gradient-to-br from-surface-indigo via-card to-surface-violet p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Base</span><span className="tabular-nums">{formatPaise(pricing.basePaise)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Distance</span><span className="tabular-nums">{formatPaise(pricing.distancePaise)}</span></div>
          {pricing.weightSurchargePaise > 0 && (
            <div className="flex justify-between"><span className="text-muted-foreground">Weight surcharge</span><span className="tabular-nums">{formatPaise(pricing.weightSurchargePaise)}</span></div>
          )}
          {pricing.surgePaise > 0 && (
            <div className="flex justify-between"><span className="text-muted-foreground">Surge</span><span className="tabular-nums">{formatPaise(pricing.surgePaise)}</span></div>
          )}
          {pricing.codFeePaise > 0 && (
            <div className="flex justify-between"><span className="text-muted-foreground">COD fee</span><span className="tabular-nums">{formatPaise(pricing.codFeePaise)}</span></div>
          )}
          <div className="flex justify-between"><span className="text-muted-foreground">GST (18%)</span><span className="tabular-nums">{formatPaise(pricing.taxPaise)}</span></div>
          <Separator />
          <div className="-mx-4 -mb-4 flex justify-between rounded-b-xl bg-brand-gradient px-4 py-3 font-medium text-base text-primary-foreground"><span>Total</span><span className="font-heading tabular-nums">{formatPaise(pricing.totalPaise)}</span></div>
        </div>
      ) : (
        <Button onClick={onCalculate} disabled={loading}>Calculate Price</Button>
      )}
    </div>
  );
}

function PaymentStep({ isCod, codAmountPaise, onChange, errors }: { isCod: boolean; codAmountPaise?: number; onChange: (d: Partial<{ isCod: boolean; codAmountPaise: number }>) => void; errors: Record<string, string> }) {
  return (
    <div className="space-y-4">
      <StepHeading icon={CreditCard} title="Payment Configuration" tone="text-violet bg-surface-violet" />
      <div className="grid gap-3 sm:flex">
        {([
          { cod: false, label: "Prepaid", icon: Wallet, tone: "text-primary bg-surface-indigo", onClick: () => onChange({ isCod: false, codAmountPaise: 0 }) },
          { cod: true, label: "Cash on Delivery", icon: Banknote, tone: "text-success bg-surface-success", onClick: () => onChange({ isCod: true }) },
        ] as const).map((opt) => {
          const active = isCod === opt.cod;
          return (
            <button
              key={opt.label}
              onClick={opt.onClick}
              aria-pressed={active}
              className={cn(
                "flex items-center gap-3 rounded-xl border-2 px-5 py-3 font-medium transition-[border-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "border-primary bg-surface-indigo shadow-[0_12px_30px_-18px_var(--glow-primary)]" : "border-border hover:border-primary/30",
              )}
            >
              <span aria-hidden="true" className={cn("flex size-8 items-center justify-center rounded-lg", opt.tone)}>
                <opt.icon className="size-4" />
              </span>
              {opt.label}
              {active && <Check className="ml-auto size-4 text-primary sm:ml-2" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {isCod && (
        <div className="max-w-xs">
          <Label htmlFor="cod-amount">COD Amount (₹) *</Label>
          <Input
            id="cod-amount"
            type="number"
            min={1}
            value={(codAmountPaise ?? 0) / 100 || ""}
            onChange={(e) => onChange({ codAmountPaise: Math.round(Number(e.target.value) * 100) })}
            aria-invalid={!!errors.cod}
          />
          {errors.cod && <p className="text-xs text-danger mt-1">{errors.cod}</p>}
          <p className="text-xs text-muted-foreground mt-1">A COD handling fee will be added to the delivery charge.</p>
        </div>
      )}
    </div>
  );
}

function ReviewStep({ data, onEdit }: { data: BookingData; onEdit: (step: number) => void }) {
  return (
    <div className="space-y-3">
      <StepHeading icon={ClipboardCheck} title="Review Your Order" />

      <ReviewSection title="Customer" onEdit={() => onEdit(0)}>
        <p>{data.customer.name} · {data.customer.phone}</p>
        {data.customer.email && <p className="text-muted-foreground">{data.customer.email}</p>}
      </ReviewSection>

      <ReviewSection title="Pickup Address" onEdit={() => onEdit(1)}>
        <p>{data.pickupAddress.line1}</p>
        <p>{data.pickupAddress.city}, {data.pickupAddress.state} — {data.pickupAddress.pinCode}</p>
      </ReviewSection>

      <ReviewSection title="Delivery Address" onEdit={() => onEdit(2)}>
        <p>{data.deliveryAddress.line1}</p>
        <p>{data.deliveryAddress.city}, {data.deliveryAddress.state} — {data.deliveryAddress.pinCode}</p>
      </ReviewSection>

      <ReviewSection title="Package" onEdit={() => onEdit(3)}>
        <p>{data.items.length} item(s) · {data.weightGrams}g</p>
        {data.items.map((item, i) => (
          <p key={i} className="text-muted-foreground">{item.name} × {item.quantity}</p>
        ))}
      </ReviewSection>

      <ReviewSection title="Service" onEdit={() => onEdit(5)}>
        <p>{data.serviceType ? SERVICE_CONFIGS[data.serviceType].label : "—"}</p>
      </ReviewSection>

      <ReviewSection title="Payment" onEdit={() => onEdit(7)}>
        <p>{data.isCod ? `COD — ${formatPaise(data.codAmountPaise ?? 0)}` : "Prepaid"}</p>
      </ReviewSection>

      {data.pricing && (
        <ReviewSection title="Total" highlight>
          <p className="font-heading text-lg font-bold tabular-nums">{formatPaise(data.pricing.totalPaise)}</p>
        </ReviewSection>
      )}
    </div>
  );
}

function ReviewSection({ title, children, onEdit, highlight = false }: { title: string; children: React.ReactNode; onEdit?: () => void; highlight?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-xl border p-3 transition-colors",
        highlight ? "border-transparent bg-brand-gradient text-primary-foreground" : "border-border bg-gradient-to-r from-surface-indigo to-transparent hover:border-primary/25",
      )}
    >
      <div className="flex items-center justify-between mb-1">
        <span className={cn("text-xs font-medium uppercase", highlight ? "text-primary-foreground/80" : "text-muted-foreground")}>{title}</span>
        {onEdit && (
          <Button variant="ghost" size="sm" className="text-xs h-6" onClick={onEdit}>
            Edit
          </Button>
        )}
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function ConfirmationStep({ orderId, awb, onCreateAnother }: { orderId: string | null; awb: string | null; onCreateAnother: () => void }) {
  const router = useRouter();

  return (
    <div className="relative text-center py-8 space-y-6">
      <RoutePath variant="wave" highlight="end" rider={false} className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-24 w-full max-w-md opacity-30" />
      <AnimatedCheck className="relative mx-auto size-20" />
      <div>
        <h3 className="text-xl font-heading font-bold">Order Created!</h3>
        <p className="text-sm text-muted-foreground mt-1">Your delivery has been booked successfully.</p>
      </div>
      {orderId && awb && (
        <div className="relative inline-flex flex-col gap-1 rounded-xl border border-primary/25 bg-gradient-to-br from-surface-indigo via-card to-surface-lime px-6 py-4 text-sm shadow-[0_18px_40px_-24px_var(--glow-primary)]">
          <span className="text-muted-foreground">Order: <span className="font-medium text-foreground">{orderId}</span></span>
          <span className="text-muted-foreground">AWB: <span className="font-mono font-medium text-foreground">{awb}</span></span>
        </div>
      )}
      <div className="flex justify-center gap-3">
        {orderId && (
          <Button onClick={() => router.push(`/merchant/orders/${orderId}`)}>
            View Order
          </Button>
        )}
        <Button variant="outline" onClick={onCreateAnother}>
          Create Another
        </Button>
      </div>
    </div>
  );
}
