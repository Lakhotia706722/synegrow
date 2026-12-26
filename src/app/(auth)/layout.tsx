import Link from "next/link";
import { brand } from "@/config/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-8">
      <div className="mb-8">
        <Link
          href="/"
          className="text-2xl font-heading font-bold text-primary hover:opacity-80 transition-opacity"
        >
          {brand.logo.wordmark}
        </Link>
      </div>
      <div className="w-full max-w-[420px]">{children}</div>
      <p className="mt-8 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground transition-colors">
          &larr; Back to home
        </Link>
      </p>
    </div>
  );
}
