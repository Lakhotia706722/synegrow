import { cn } from "@/lib/utils";

const roundedMap = {
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  full: "rounded-full",
} as const;

interface SkeletonProps {
  className?: string;
  rounded?: keyof typeof roundedMap;
}

export function Skeleton({ className, rounded = "md" }: SkeletonProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative overflow-hidden bg-muted",
        roundedMap[rounded],
        className,
      )}
    >
      <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-foreground/[0.06] to-transparent animate-shimmer" />
    </div>
  );
}
