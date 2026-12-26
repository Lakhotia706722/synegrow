"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, PackageSearch, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { CustomerOtpForm } from "@/components/tracking/customer-otp-form";
import { api, ApiClientError } from "@/lib/api/client";
import { awbLookupSchema } from "@/lib/validations/tracking";
import { type PublicShipmentSummary } from "@/lib/types";
import { STAGE_HEADLINES } from "@/features/tracking/public-presentation";

function AwbLookupForm() {
  const id = useId();
  const router = useRouter();
  const [awb, setAwb] = useState("");
  const [last4, setLast4] = useState("");
  const [errors, setErrors] = useState<{ awb?: string; phoneLast4?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const parsed = awbLookupSchema.safeParse({ awb, phoneLast4: last4 });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "awb" || key === "phoneLast4") next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const { token } = await api.track.lookupAwb(parsed.data);
      router.push(`/track/${token}`);
    } catch (err) {
      setErrors({ form: err instanceof ApiClientError ? err.message : "Something went wrong. Try again." });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-awb`}>AWB number</Label>
        <Input
          id={`${id}-awb`}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="SYN1234567890"
          className="font-mono uppercase"
          value={awb}
          onChange={(e) => setAwb(e.target.value)}
          aria-invalid={errors.awb ? true : undefined}
          aria-describedby={errors.awb ? `${id}-awb-error` : `${id}-awb-hint`}
        />
        {errors.awb ? (
          <p id={`${id}-awb-error`} className="text-sm text-danger">{errors.awb}</p>
        ) : (
          <p id={`${id}-awb-hint`} className="text-xs text-muted-foreground">Printed on your shipping label and order message.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-last4`}>Last 4 digits of your mobile number</Label>
        <Input
          id={`${id}-last4`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="1234"
          className="font-mono tracking-[0.3em] tabular-nums sm:max-w-40"
          value={last4}
          onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
          aria-invalid={errors.phoneLast4 ? true : undefined}
          aria-describedby={errors.phoneLast4 ? `${id}-last4-error` : undefined}
        />
        {errors.phoneLast4 && <p id={`${id}-last4-error`} className="text-sm text-danger">{errors.phoneLast4}</p>}
      </div>
      {errors.form && (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <PackageSearch className="size-4" aria-hidden />}
        Track shipment
      </Button>
    </form>
  );
}

function ShipmentList({ shipments, onBack }: { shipments: PublicShipmentSummary[]; onBack: () => void }) {
  if (shipments.length === 0) {
    return (
      <div className="space-y-3 text-center">
        <p className="font-medium">No shipments found</p>
        <p className="text-sm text-muted-foreground">
          We couldn&apos;t find any recent shipments for this number. Try the AWB on your shipping label instead.
        </p>
        <Button variant="outline" onClick={onBack}>Try another number</Button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {shipments.length === 1 ? "1 shipment" : `${shipments.length} shipments`} for this number. Choose one to track.
      </p>
      <ul className="space-y-2">
        {shipments.map((s) => (
          <li key={s.token}>
            <Link
              href={`/track/${s.token}`}
              className="group flex items-center gap-3 rounded-[10px] border border-border p-3 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-medium">{s.awb}</span>
                  <OrderStatusBadge status={s.status} label={STAGE_HEADLINES[s.stage]} />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>{s.merchantName}</span>
                  <span aria-hidden>·</span>
                  <span>{s.city}</span>
                  <span aria-hidden>·</span>
                  <span>{new Date(s.orderedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  <ServiceBadge serviceType={s.serviceType} />
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Button variant="link" className="h-auto px-0" onClick={onBack}>Use another number</Button>
    </div>
  );
}

function MobileLookup() {
  const [shipments, setShipments] = useState<PublicShipmentSummary[] | null>(null);
  const [round, setRound] = useState(0);

  if (shipments) {
    return (
      <ShipmentList
        shipments={shipments}
        onBack={() => {
          setShipments(null);
          setRound((r) => r + 1);
        }}
      />
    );
  }
  return (
    <CustomerOtpForm
      key={round}
      purpose="lookup"
      phoneHint="We'll send a 6-digit code to confirm it's you."
      onVerified={(result) => {
        if (result.purpose === "lookup") setShipments(result.shipments);
      }}
    />
  );
}

export default function TrackSearchView() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      <div className="mb-8 text-center">
        <p className="text-sm font-medium text-primary">Shipment tracking</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight sm:text-4xl">Where&apos;s my package?</h1>
        <p className="mt-3 text-muted-foreground">
          Track with the AWB on your shipping label, or with the mobile number you gave the seller.
        </p>
      </div>

      <Card>
        <CardContent className="pt-2">
          <Tabs defaultValue="awb">
            <TabsList className="mb-5 grid w-full grid-cols-2">
              <TabsTrigger value="awb">
                <PackageSearch className="size-4" aria-hidden /> AWB number
              </TabsTrigger>
              <TabsTrigger value="mobile">
                <Smartphone className="size-4" aria-hidden /> Mobile number
              </TabsTrigger>
            </TabsList>
            <TabsContent value="awb">
              <AwbLookupForm />
            </TabsContent>
            <TabsContent value="mobile">
              <MobileLookup />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        Have a tracking link from your order message? Open it directly, no search needed.
      </p>
    </div>
  );
}
