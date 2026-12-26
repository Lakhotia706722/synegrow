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
        "animate-pulse bg-muted",
        roundedMap[rounded],
        className,
      )}
    />
  );
}
