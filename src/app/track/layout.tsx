import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export const metadata: Metadata = {
  title: "Track your shipment",
  description: `Follow your ${brand.name} delivery.`,
  // Tracking links are private to the customer: keep them out of search results…
  robots: { index: false, follow: false },
  // …and out of the Referer sent to the map tile server (origin only).
  referrer: "strict-origin",
};

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border/60">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="font-heading text-lg font-bold hover:opacity-80 transition-opacity">
            {brand.shortName}
            <span className="text-primary">.</span>
            <span className="sr-only"> home</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              href="/track"
              className="rounded-[10px] px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Track another
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-border/60 px-4 py-6 text-center text-xs text-muted-foreground">
        <p>
          Delivered by {brand.name}.{" "}
          <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">
            Visit our website
          </Link>
        </p>
        <p className="mt-1">Release 1 demo: all shipments, people and numbers are sample data.</p>
      </footer>
    </div>
  );
}
