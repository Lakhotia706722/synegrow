"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  User,
  MapPin,
  Zap,
  CreditCard,
  ClipboardCheck,
  CheckCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuthStore } from "@/stores/auth";
import { useOnboardingStore } from "@/stores/onboarding";
import {
  type OnboardingStep,
  ONBOARDING_STEPS,
  STEP_LABELS,
  MERCHANT_CATEGORIES,
  CATEGORY_LABELS,
} from "@/features/onboarding/types";
import {
  businessStepSchema,
  contactStepSchema,
  addressStepSchema,
  planStepSchema,
} from "@/features/onboarding/validation";
import { PINCODE_MAP } from "@/lib/mock/seed/geography";
import { getAvailableServices } from "@/features/orders/serviceability";
import { put, getAll } from "@/lib/mock/db";
import type { Merchant, MerchantPlan, ServiceType } from "@/lib/types";

const STEP_ICONS: Record<OnboardingStep, typeof Building2> = {
  business: Building2,
  contact: User,
  address: MapPin,
  serviceability: Zap,
  plan: CreditCard,
  review: ClipboardCheck,
  complete: CheckCircle,
};

const PLAN_FEATURES: Record<MerchantPlan, { name: string; price: string; features: string[] }> = {
  starter: {
    name: "Starter",
    price: "Free",
    features: ["Up to 100 orders/month", "Basic analytics", "Email support", "Standard delivery"],
  },
  growth: {
    name: "Growth",
    price: "₹2,999/mo",
    features: ["Up to 1,000 orders/month", "Advanced analytics", "Priority support", "All delivery types", "API access"],
  },
  enterprise: {
    name: "Enterprise",
    price: "Custom",
    features: ["Unlimited orders", "Custom analytics", "Dedicated account manager", "All delivery types", "Full API + webhooks", "SLA guarantee"],
  },
};

export default function OnboardingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const user = useAuthStore((s) => s.user);
  const { currentStep, data, nextStep, prevStep, setStep, updateData, reset } = useOnboardingStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [availableServices, setAvailableServices] = useState<ServiceType[]>([]);
  const [pincodeValid, setPincodeValid] = useState<boolean | null>(null);

  useEffect(() => {
    useOnboardingStore.getState().hydrate();
  }, []);

  useEffect(() => {
    if (user) {
      if (!data.name && user.name) updateData({ name: user.name });
      if (!data.email && user.email) updateData({ email: user.email });
      if (!data.phone && user.phone) updateData({ phone: user.phone });
    }
  }, [user, data.name, data.email, data.phone, updateData]);

  const currentIdx = ONBOARDING_STEPS.indexOf(currentStep);
  const visibleSteps = ONBOARDING_STEPS.filter((s) => s !== "complete");

  const checkPincode = useCallback((pin: string) => {
    if (pin.length !== 6) {
      setPincodeValid(null);
      setAvailableServices([]);
      return;
    }
    const entry = PINCODE_MAP.get(pin);
    if (entry) {
      setPincodeValid(true);
      updateData({ city: entry.city, state: entry.state });
      setAvailableServices(getAvailableServices(pin, pin, 10));
    } else {
      setPincodeValid(false);
      setAvailableServices([]);
    }
  }, [updateData]);

  async function handleComplete() {
    if (!user) return;
    setIsSubmitting(true);
    try {
      const merchants = await getAll("merchants");
      const nextId = `MER-${String(merchants.length + 1).padStart(4, "0")}`;
      const pincodeEntry = PINCODE_MAP.get(data.pinCode);

      const merchant: Merchant = {
        id: nextId,
        name: data.name,
        businessName: data.businessName,
        email: data.email,
        phone: data.phone,
        gstin: data.gstin || undefined,
        address: {
          line1: data.addressLine1,
          line2: data.addressLine2 || undefined,
          city: data.city,
          state: data.state,
          pinCode: data.pinCode,
          lat: pincodeEntry ? 19.076 : 0,
          lng: pincodeEntry ? 72.877 : 0,
          landmark: data.landmark || undefined,
        },
        plan: data.plan,
        status: "active",
        category: data.category,
        createdAt: new Date().toISOString(),
      };

      await put("merchants", merchant);

      const users = await getAll("users");
      const currentUser = users.find((u) => u.id === user.id);
      if (currentUser) {
        await put("users", { ...currentUser, merchantId: nextId, onboardingComplete: true });
        useAuthStore.setState({
          user: { ...user, merchantId: nextId, onboardingComplete: true },
        });
      }

      reset();
      toast({ title: "Onboarding complete!", description: "Your merchant account is ready", variant: "success" });
      router.push("/merchant");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Progress */}
      <div className="mb-6 flex items-center gap-1" role="progressbar" aria-valuenow={currentIdx + 1} aria-valuemax={visibleSteps.length}>
        {visibleSteps.map((step, i) => {
          const Icon = STEP_ICONS[step];
          const isActive = step === currentStep;
          const isDone = i < currentIdx;
          return (
            <div key={step} className="flex items-center flex-1">
              <button
                onClick={() => isDone ? setStep(step) : undefined}
                disabled={!isDone}
                className={`flex items-center gap-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? "text-primary"
                    : isDone
                      ? "text-success cursor-pointer hover:text-success/80"
                      : "text-muted-foreground"
                }`}
                aria-current={isActive ? "step" : undefined}
              >
                <Icon className="size-4 shrink-0" />
                <span className="hidden sm:inline">{STEP_LABELS[step]}</span>
              </button>
              {i < visibleSteps.length - 1 && (
                <div
                  className={`flex-1 h-px mx-2 ${
                    isDone ? "bg-success" : "bg-border"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {currentStep === "business" && (
        <BusinessStep data={data} updateData={updateData} onNext={nextStep} />
      )}
      {currentStep === "contact" && (
        <ContactStep data={data} updateData={updateData} onNext={nextStep} onPrev={prevStep} />
      )}
      {currentStep === "address" && (
        <AddressStep data={data} updateData={updateData} onNext={nextStep} onPrev={prevStep} checkPincode={checkPincode} pincodeValid={pincodeValid} />
      )}
      {currentStep === "serviceability" && (
        <ServiceabilityStep data={data} availableServices={availableServices} pincodeValid={pincodeValid} onNext={nextStep} onPrev={prevStep} />
      )}
      {currentStep === "plan" && (
        <PlanStep data={data} updateData={updateData} onNext={nextStep} onPrev={prevStep} />
      )}
      {currentStep === "review" && (
        <ReviewStep data={data} onPrev={prevStep} onComplete={handleComplete} isSubmitting={isSubmitting} setStep={setStep} />
      )}
      {currentStep === "complete" && <CompleteStep />}
    </div>
  );
}

interface StepProps {
  data: ReturnType<typeof useOnboardingStore.getState>["data"];
  updateData: (partial: Partial<typeof useOnboardingStore.getState extends () => infer S ? S extends { data: infer D } ? D : never : never>) => void;
  onNext: () => void;
  onPrev?: () => void;
}

function BusinessStep({ data, updateData, onNext }: StepProps) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(businessStepSchema),
    defaultValues: { businessName: data.businessName, category: data.category as typeof MERCHANT_CATEGORIES[number] | undefined, gstin: data.gstin },
  });

  function onSubmit(values: { businessName: string; category: string; gstin?: string }) {
    updateData({ businessName: values.businessName, category: values.category, gstin: values.gstin ?? "" });
    onNext();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading"><h1>Business Information</h1></CardTitle>
        <CardDescription>Tell us about your business</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="businessName">Business name</Label>
            <Input id="businessName" placeholder="Your business name" aria-invalid={!!errors.businessName} {...register("businessName")} />
            {errors.businessName && <p className="text-xs text-destructive">{errors.businessName.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              aria-invalid={!!errors.category}
              {...register("category")}
            >
              <option value="">Select a category</option>
              {MERCHANT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{CATEGORY_LABELS[cat]}</option>
              ))}
            </select>
            {errors.category && <p className="text-xs text-destructive">{errors.category.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="gstin">GSTIN (optional)</Label>
            <Input id="gstin" placeholder="22AAAAA0000A1Z5" {...register("gstin")} />
            {errors.gstin && <p className="text-xs text-destructive">{errors.gstin.message}</p>}
          </div>
          <Button type="submit" className="w-full" size="lg">
            Continue <ArrowRight className="size-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ContactStep({ data, updateData, onNext, onPrev }: StepProps) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(contactStepSchema),
    defaultValues: { name: data.name, email: data.email, phone: data.phone },
  });

  function onSubmit(values: { name: string; email: string; phone: string }) {
    updateData(values);
    onNext();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading"><h1>Contact Details</h1></CardTitle>
        <CardDescription>Primary contact for your business</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="contact-name">Full name</Label>
            <Input id="contact-name" placeholder="Your name" aria-invalid={!!errors.name} {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-email">Email</Label>
            <Input id="contact-email" type="email" placeholder="you@example.com" aria-invalid={!!errors.email} {...register("email")} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-phone">Phone</Label>
            <Input id="contact-phone" placeholder="+91XXXXXXXXXX" aria-invalid={!!errors.phone} {...register("phone")} />
            {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="lg" onClick={onPrev} className="flex-1">
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button type="submit" size="lg" className="flex-1">
              Continue <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function AddressStep({ data, updateData, onNext, onPrev, checkPincode, pincodeValid }: StepProps & { checkPincode: (pin: string) => void; pincodeValid: boolean | null }) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(addressStepSchema),
    defaultValues: {
      addressLine1: data.addressLine1,
      addressLine2: data.addressLine2,
      city: data.city,
      state: data.state,
      pinCode: data.pinCode,
      landmark: data.landmark,
    },
  });

  function onSubmit(values: { addressLine1: string; addressLine2?: string; city: string; state: string; pinCode: string; landmark?: string }) {
    updateData({
      addressLine1: values.addressLine1,
      addressLine2: values.addressLine2 ?? "",
      city: values.city,
      state: values.state,
      pinCode: values.pinCode,
      landmark: values.landmark ?? "",
    });
    checkPincode(values.pinCode);
    onNext();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading"><h1>Pickup Address</h1></CardTitle>
        <CardDescription>Where riders will pick up orders</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="addressLine1">Address line 1</Label>
            <Input id="addressLine1" placeholder="Building, street" aria-invalid={!!errors.addressLine1} {...register("addressLine1")} />
            {errors.addressLine1 && <p className="text-xs text-destructive">{errors.addressLine1.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="addressLine2">Address line 2 (optional)</Label>
            <Input id="addressLine2" placeholder="Floor, unit" {...register("addressLine2")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pinCode">PIN Code</Label>
            <Input
              id="pinCode"
              placeholder="6-digit PIN code"
              maxLength={6}
              aria-invalid={!!errors.pinCode}
              {...register("pinCode", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => checkPincode(e.target.value),
              })}
            />
            {errors.pinCode && <p className="text-xs text-destructive">{errors.pinCode.message}</p>}
            {pincodeValid === true && <p className="text-xs text-success">PIN code is in our service network</p>}
            {pincodeValid === false && <p className="text-xs text-destructive">PIN code is not in our service network</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input id="city" placeholder="City" aria-invalid={!!errors.city} {...register("city")} />
              {errors.city && <p className="text-xs text-destructive">{errors.city.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Input id="state" placeholder="State" aria-invalid={!!errors.state} {...register("state")} />
              {errors.state && <p className="text-xs text-destructive">{errors.state.message}</p>}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="landmark">Landmark (optional)</Label>
            <Input id="landmark" placeholder="Near..." {...register("landmark")} />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="lg" onClick={onPrev} className="flex-1">
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button type="submit" size="lg" className="flex-1">
              Continue <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ServiceabilityStep({ data, availableServices, pincodeValid, onNext, onPrev }: Omit<StepProps, "updateData"> & { availableServices: ServiceType[]; pincodeValid: boolean | null }) {
  const SERVICE_LABELS: Record<ServiceType, string> = {
    instant: "60-Minute Delivery",
    sameDay: "Same-Day Delivery",
    nextDay: "Next-Day Delivery",
    onDemand: "On-Demand Courier",
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading"><h1>Service Availability</h1></CardTitle>
        <CardDescription>Services available from PIN code {data.pinCode}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {pincodeValid === false ? (
          <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive">
            Your PIN code ({data.pinCode}) is not currently in our service network. Please go back and enter a serviceable PIN code.
          </div>
        ) : (
          <div className="space-y-3">
            {(["instant", "sameDay", "nextDay", "onDemand"] as ServiceType[]).map((st) => {
              const isAvailable = availableServices.includes(st);
              return (
                <div
                  key={st}
                  className={`flex items-center justify-between rounded-lg border p-3 ${
                    isAvailable ? "border-success/30 bg-success/5" : "border-border opacity-50"
                  }`}
                >
                  <span className="text-sm font-medium">{SERVICE_LABELS[st]}</span>
                  <Badge variant={isAvailable ? "success" : "outline"}>
                    {isAvailable ? "Available" : "Not available"}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onPrev} className="flex-1">
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button type="button" size="lg" onClick={onNext} className="flex-1" disabled={pincodeValid === false}>
            Continue <ArrowRight className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PlanStep({ data, updateData, onNext, onPrev }: StepProps) {
  const { handleSubmit } = useForm({
    resolver: zodResolver(planStepSchema),
    defaultValues: { plan: data.plan },
  });

  function onSubmit() {
    onNext();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading"><h1>Choose Your Plan</h1></CardTitle>
        <CardDescription>You can change your plan anytime</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3">
            {(Object.entries(PLAN_FEATURES) as [MerchantPlan, typeof PLAN_FEATURES[MerchantPlan]][]).map(([key, plan]) => (
              <label
                key={key}
                className={`flex flex-col gap-2 rounded-lg border p-4 cursor-pointer transition-colors ${
                  data.plan === key ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="plan"
                      value={key}
                      checked={data.plan === key}
                      onChange={() => updateData({ plan: key })}
                      className="accent-primary"
                    />
                    <div>
                      <span className="text-sm font-medium">{plan.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{plan.price}</span>
                    </div>
                  </div>
                  {key === "growth" && <Badge variant="default">Popular</Badge>}
                </div>
                <ul className="ml-7 space-y-1">
                  {plan.features.map((f) => (
                    <li key={f} className="text-xs text-muted-foreground">• {f}</li>
                  ))}
                </ul>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="lg" onClick={onPrev} className="flex-1">
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button type="submit" size="lg" className="flex-1">
              Continue <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ReviewStep({ data, onPrev, onComplete, isSubmitting, setStep }: {
  data: ReturnType<typeof useOnboardingStore.getState>["data"];
  onPrev: () => void;
  onComplete: () => void;
  isSubmitting: boolean;
  setStep: (step: OnboardingStep) => void;
}) {
  const sections = [
    { label: "Business", step: "business" as OnboardingStep, items: [
      ["Business Name", data.businessName],
      ["Category", CATEGORY_LABELS[data.category] ?? data.category],
      ["GSTIN", data.gstin || "Not provided"],
    ]},
    { label: "Contact", step: "contact" as OnboardingStep, items: [
      ["Name", data.name],
      ["Email", data.email],
      ["Phone", data.phone],
    ]},
    { label: "Pickup Address", step: "address" as OnboardingStep, items: [
      ["Address", [data.addressLine1, data.addressLine2].filter(Boolean).join(", ")],
      ["City", `${data.city}, ${data.state}`],
      ["PIN Code", data.pinCode],
    ]},
    { label: "Plan", step: "plan" as OnboardingStep, items: [
      ["Selected Plan", PLAN_FEATURES[data.plan].name],
      ["Price", PLAN_FEATURES[data.plan].price],
    ]},
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading"><h1>Review & Confirm</h1></CardTitle>
        <CardDescription>Please review your details before submitting</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {sections.map((section, i) => (
          <div key={section.label}>
            {i > 0 && <Separator className="my-4" />}
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium">{section.label}</h3>
              <button
                onClick={() => setStep(section.step)}
                className="text-xs text-primary hover:underline"
              >
                Edit
              </button>
            </div>
            <dl className="space-y-1">
              {section.items.map(([label, value]) => (
                <div key={label} className="flex justify-between text-sm">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        <div className="flex gap-2 pt-2">
          <Button type="button" variant="outline" size="lg" onClick={onPrev} className="flex-1">
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button type="button" size="lg" onClick={onComplete} disabled={isSubmitting} className="flex-1">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Creating...
              </>
            ) : (
              "Complete Setup"
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function CompleteStep() {
  const router = useRouter();
  return (
    <Card>
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex size-16 items-center justify-center rounded-full bg-success/10 text-success">
          <CheckCircle className="size-8" />
        </div>
        <CardTitle className="text-xl font-heading"><h1>You&apos;re all set!</h1></CardTitle>
        <CardDescription>Your merchant account is ready. Start shipping today.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button size="lg" className="w-full" onClick={() => router.push("/merchant")}>
          Go to Dashboard <ArrowRight className="size-4" />
        </Button>
      </CardContent>
    </Card>
  );
}
