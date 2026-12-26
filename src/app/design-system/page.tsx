"use client";

import { useState, useEffect } from "react";
import { brand } from "@/config/brand";
import {
  LayoutDashboard,
  Package,
  Truck,
  BarChart3,
  Settings,
  Search,
  ChevronDown,
  Check,
  Info,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuGroup,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

import { Reveal } from "@/components/motion/reveal";
import { CountUp } from "@/components/motion/count-up";
import { Marquee } from "@/components/motion/marquee";
import { TiltCard } from "@/components/motion/tilt-card";
import { MagneticButton } from "@/components/motion/magnetic-button";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { Skeleton } from "@/components/motion/skeleton";
import { Drawer } from "@/components/motion/drawer";
import { CommandPalette } from "@/components/motion/command-palette";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { DemoResetCard } from "@/components/shared/demo-reset-card";
import { TrackingShowcase } from "./tracking-showcase";
import { useToast } from "@/hooks/use-toast";

const tokenSwatches = [
  { label: "Ink", var: "--background", className: "bg-[#0b0b23]" },
  { label: "Primary", var: "--primary", className: "bg-primary" },
  { label: "Accent", var: "--accent", className: "bg-accent" },
  { label: "Success", var: "--success", className: "bg-success" },
  { label: "Warning", var: "--warning", className: "bg-warning" },
  { label: "Danger", var: "--destructive", className: "bg-destructive" },
] as const;

const commandGroups = [
  {
    heading: "Navigation",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, onSelect: () => {}, shortcut: "⌘D" },
      { label: "Orders", icon: Package, onSelect: () => {}, shortcut: "⌘O" },
      { label: "Riders", icon: Truck, onSelect: () => {} },
      { label: "Analytics", icon: BarChart3, onSelect: () => {} },
      { label: "Settings", icon: Settings, onSelect: () => {} },
    ],
  },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Reveal>
      <section className="space-y-6">
        <h2 className="font-heading text-2xl font-semibold tracking-tight">{title}</h2>
        <Separator />
        {children}
      </section>
    </Reveal>
  );
}

export default function DesignSystemPage() {
  const { toast } = useToast();
  const [switchOn, setSwitchOn] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  return (
    <>
      <CmdKListener onOpen={() => setCmdOpen(true)} />
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} groups={commandGroups} />

      <main className="mx-auto w-full max-w-5xl space-y-16 px-6 py-12">
        {/* Header */}
        <Reveal>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Phase 1 &middot; Design System
              </p>
              <h1 className="mt-2 font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
                {brand.name}
              </h1>
              <p className="mt-2 max-w-lg text-sm text-muted-foreground sm:text-base">
                Component library and animation showcase. Every component below is
                interactive, accessible, and theme-aware.
              </p>
            </div>
            <ThemeToggle />
          </div>
        </Reveal>

        {/* 1. Brand Identity */}
        <Section title="Brand Identity">
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {tokenSwatches.map((s) => (
                <div
                  key={s.label}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3"
                >
                  <span className={`size-10 rounded-lg ${s.className}`} />
                  <span className="text-xs font-medium">{s.label}</span>
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardContent className="space-y-2 p-4">
                  <p className="font-heading text-lg font-semibold">Sora Heading</p>
                  <p className="text-sm text-muted-foreground">
                    Inter body text — the default sans-serif for all UI content.
                  </p>
                  <p className="tabular-nums text-sm text-muted-foreground">
                    Tabular: 1,234,567.89
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-2 p-4">
                  <p className="text-sm text-muted-foreground">
                    4px spacing grid &middot; 16px card radius &middot; 10px control radius
                  </p>
                  <div className="flex gap-2">
                    <span className="rounded-lg border border-border px-3 py-1 text-xs">rounded-lg</span>
                    <span className="rounded-2xl border border-border px-3 py-1 text-xs">rounded-2xl</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </Section>

        {/* 2. Buttons */}
        <Section title="Buttons">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="default">Default</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="link">Link</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="xs">Extra Small</Button>
              <Button size="sm">Small</Button>
              <Button size="default">Default</Button>
              <Button size="lg">Large</Button>
              <Button size="icon"><Search className="size-4" /></Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled>Disabled</Button>
              <Button>
                <Package className="size-4" data-icon="inline-start" />
                With Icon
              </Button>
            </div>
          </div>
        </Section>

        {/* 3. Form Controls */}
        <Section title="Form Controls">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="merchant@example.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <Input id="search" type="search" placeholder="Search orders..." />
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="notifications"
                checked={switchOn}
                onCheckedChange={setSwitchOn}
              />
              <Label htmlFor="notifications">
                Notifications {switchOn ? "on" : "off"}
              </Label>
            </div>
          </div>
        </Section>

        {/* 4. Badges */}
        <Section title="Badges">
          <div className="flex flex-wrap gap-2">
            <Badge>Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="destructive">Destructive</Badge>
            <Badge variant="success">Success</Badge>
            <Badge variant="warning">Warning</Badge>
          </div>
        </Section>

        {/* 5. Cards */}
        <Section title="Cards">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { title: "Total Orders", value: 2847, suffix: "", change: "+12%" },
              { title: "On-Time Rate", value: 94.2, suffix: "%", change: "+2.1%" },
              { title: "Active Riders", value: 86, suffix: "", change: "+5" },
            ].map((card) => (
              <Card key={card.title}>
                <CardHeader className="p-4 pb-2">
                  <CardDescription>{card.title}</CardDescription>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <p className="font-heading text-2xl font-semibold tabular-nums">
                    <CountUp to={card.value} decimals={card.suffix === "%" ? 1 : 0} suffix={card.suffix} />
                  </p>
                  <p className="mt-1 text-xs text-success">{card.change}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </Section>

        {/* 6. Feedback */}
        <Section title="Feedback">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => toast({ title: "Default toast", description: "This is a notification." })}
              >
                Default toast
              </Button>
              <Button
                variant="outline"
                onClick={() => toast({ title: "Order delivered", variant: "success" })}
              >
                Success toast
              </Button>
              <Button
                variant="outline"
                onClick={() => toast({ title: "SLA at risk", description: "Order #1234 may miss the 60-min promise.", variant: "warning" })}
              >
                Warning toast
              </Button>
              <Button
                variant="outline"
                onClick={() => toast({ title: "Delivery failed", variant: "destructive" })}
              >
                Destructive toast
              </Button>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">Skeleton loading</p>
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-64" />
                <Skeleton className="h-4 w-32" />
                <div className="flex gap-3">
                  <Skeleton className="h-10 w-10" rounded="full" />
                  <div className="space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Section>

        {/* 7. Overlays */}
        <Section title="Overlays">
          <div className="flex flex-wrap gap-2">
            <Dialog>
              <DialogTrigger render={<Button variant="outline" />}>
                Open Dialog
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Confirm Action</DialogTitle>
                  <DialogDescription>
                    Are you sure you want to proceed? This action cannot be undone.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>
                    Cancel
                  </DialogClose>
                  <DialogClose render={<Button />}>
                    Confirm
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Sheet>
              <SheetTrigger render={<Button variant="outline" />}>
                Open Sheet
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Order Details</SheetTitle>
                  <SheetDescription>
                    View and manage order information.
                  </SheetDescription>
                </SheetHeader>
                <div className="p-4 text-sm text-muted-foreground">
                  Sheet content slides in from the right. Use for detail panels,
                  filters, and secondary forms.
                </div>
              </SheetContent>
            </Sheet>

            <Button variant="outline" onClick={() => setDrawerOpen(true)}>
              Open Drawer
            </Button>
            <Drawer
              open={drawerOpen}
              onOpenChange={setDrawerOpen}
              title="Quick Actions"
              description="Select an action to perform."
            >
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>Drawer content slides up from the bottom on mobile.</p>
                <p>Ideal for mobile-first action sheets and quick selections.</p>
              </div>
            </Drawer>
          </div>
        </Section>

        {/* 8. Navigation */}
        <Section title="Navigation">
          <div className="space-y-4">
            <Tabs defaultValue="orders">
              <TabsList>
                <TabsTrigger value="orders">Orders</TabsTrigger>
                <TabsTrigger value="tracking">Tracking</TabsTrigger>
                <TabsTrigger value="analytics">Analytics</TabsTrigger>
              </TabsList>
              <TabsContent value="orders" className="mt-3 text-sm text-muted-foreground">
                Orders tab — manage shipments, bulk import, and handle exceptions.
              </TabsContent>
              <TabsContent value="tracking" className="mt-3 text-sm text-muted-foreground">
                Tracking tab — live map, ETA countdown, and delivery status.
              </TabsContent>
              <TabsContent value="analytics" className="mt-3 text-sm text-muted-foreground">
                Analytics tab — charts, KPIs, and performance metrics.
              </TabsContent>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" />}>
                  Dropdown <ChevronDown className="size-4" data-icon="inline-end" />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem>View details</DropdownMenuItem>
                    <DropdownMenuItem>Edit order</DropdownMenuItem>
                    <DropdownMenuItem>Print label</DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive">Cancel order</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger render={<Button variant="outline" size="icon" />}>
                  <Info className="size-4" />
                </TooltipTrigger>
                <TooltipContent>
                  Hover tooltips for contextual help
                </TooltipContent>
              </Tooltip>

              <Button
                variant="outline"
                onClick={() => setCmdOpen(true)}
              >
                <Search className="size-4" data-icon="inline-start" />
                Command Palette
                <kbd className="ml-2 hidden rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
                  ⌘K
                </kbd>
              </Button>
            </div>
          </div>
        </Section>

        {/* 9. Motion Components */}
        <Section title="Motion Components">
          <div className="space-y-8">
            {/* Reveal directions */}
            <div>
              <p className="mb-3 text-sm font-medium">Reveal (scroll-triggered)</p>
              <div className="grid gap-3 sm:grid-cols-4">
                {(["up", "down", "left", "right"] as const).map((dir) => (
                  <Reveal key={dir} direction={dir} delay={0.1}>
                    <div className="rounded-2xl border border-border bg-card p-4 text-center text-sm">
                      Reveal {dir}
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>

            {/* CountUp */}
            <div>
              <p className="mb-3 text-sm font-medium">CountUp</p>
              <div className="flex flex-wrap gap-6">
                <div className="text-center">
                  <p className="font-heading text-3xl font-semibold">
                    <CountUp to={5000} />
                  </p>
                  <p className="text-xs text-muted-foreground">Orders</p>
                </div>
                <div className="text-center">
                  <p className="font-heading text-3xl font-semibold">
                    <CountUp to={94.7} decimals={1} suffix="%" />
                  </p>
                  <p className="text-xs text-muted-foreground">On-time</p>
                </div>
                <div className="text-center">
                  <p className="font-heading text-3xl font-semibold">
                    <CountUp to={42} prefix="₹" suffix="k" />
                  </p>
                  <p className="text-xs text-muted-foreground">Revenue</p>
                </div>
              </div>
            </div>

            {/* Marquee */}
            <div>
              <p className="mb-3 text-sm font-medium">Marquee (hover to pause)</p>
              <Marquee>
                {["Shopify", "WooCommerce", "Magento", "BigCommerce", "Amazon", "Flipkart", "Myntra", "Nykaa"].map(
                  (name) => (
                    <span
                      key={name}
                      className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium"
                    >
                      {name}
                    </span>
                  ),
                )}
              </Marquee>
            </div>

            {/* Stagger */}
            <div>
              <p className="mb-3 text-sm font-medium">Stagger</p>
              <Stagger className="grid gap-2 sm:grid-cols-4">
                {["Created", "Assigned", "Picked Up", "Delivered"].map((status) => (
                  <StaggerItem key={status}>
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
                      <Check className="size-3.5 text-success" />
                      {status}
                    </div>
                  </StaggerItem>
                ))}
              </Stagger>
            </div>

            {/* TiltCard */}
            <div>
              <p className="mb-3 text-sm font-medium">TiltCard (hover for 3D effect)</p>
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { title: "60-Minute Delivery", desc: "Instant within 5 km radius" },
                  { title: "Same Day", desc: "Before 1 PM cut-off" },
                  { title: "Next Day", desc: "Broadest coverage" },
                ].map((item) => (
                  <TiltCard key={item.title}>
                    <Card>
                      <CardHeader className="p-4">
                        <CardTitle className="text-sm">{item.title}</CardTitle>
                        <CardDescription className="text-xs">{item.desc}</CardDescription>
                      </CardHeader>
                    </Card>
                  </TiltCard>
                ))}
              </div>
            </div>

            {/* MagneticButton */}
            <div>
              <p className="mb-3 text-sm font-medium">MagneticButton (hover near to attract)</p>
              <div className="flex gap-4">
                <MagneticButton>
                  <Button size="lg">Ship Now</Button>
                </MagneticButton>
                <MagneticButton strength={15}>
                  <Button variant="outline" size="lg">Learn More</Button>
                </MagneticButton>
              </div>
            </div>
          </div>
        </Section>

        {/* Phase 7.1: shared tracking components */}
        <Section title="Tracking Components">
          <p className="text-sm text-muted-foreground">
            Shared timeline, live map, ETA and delivery-promise engines used by tracking, rider and admin views.
          </p>
          <TrackingShowcase />
        </Section>

        {/* 10. Responsive note */}
        <Reveal>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Responsive &amp; Accessible</p>
                  <p className="mt-1">
                    All components support 360px–1920px viewports with no horizontal overflow.
                    Keyboard navigation, visible focus rings, screen reader labels, and{" "}
                    <code className="rounded bg-muted px-1 py-0.5 text-xs">prefers-reduced-motion</code>{" "}
                    are built in. Dark and light themes toggle instantly via the sun/moon button above.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </Reveal>

        <DemoResetCard />
      </main>
    </>
  );
}

function CmdKListener({ onOpen }: { onOpen: () => void }) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        onOpen();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onOpen]);
  return null;
}
