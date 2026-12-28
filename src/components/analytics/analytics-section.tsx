import { AlertTriangle, RotateCcw } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { cn } from "@/lib/utils";

interface AnalyticsSectionProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Shows a skeleton only on the first load; refetches keep the previous content visible. */
  loading?: boolean;
  hasData?: boolean;
  error?: string | null;
  onRetry?: () => void;
  skeletonHeight?: string;
  className?: string;
  children?: React.ReactNode;
}

export function AnalyticsSection({
  title,
  description,
  action,
  loading = false,
  hasData = true,
  error,
  onRetry,
  skeletonHeight = "h-72",
  className,
  children,
}: AnalyticsSectionProps) {
  let body: React.ReactNode = children;
  if (error && !hasData) {
    body = (
      <div
        className={cn("flex flex-col items-center justify-center gap-3 text-center", skeletonHeight)}
        role="alert"
      >
        <AlertTriangle className="size-5 text-warning" aria-hidden />
        <p className="text-sm text-muted-foreground">Could not load this section. {error}</p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCcw className="mr-1.5 size-3.5" aria-hidden />
            Retry
          </Button>
        )}
      </div>
    );
  } else if (loading && !hasData) {
    body = <Skeleton className={cn("w-full rounded-[10px]", skeletonHeight)} />;
  }

  return (
    <Card className={cn("relative min-w-0 overflow-hidden", className)} aria-busy={loading || undefined}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-surface-indigo to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      <CardHeader className="relative">
        <CardTitle className="flex items-center gap-2 font-heading">
          <span aria-hidden="true" className="h-4 w-1 rounded-full bg-brand-gradient" />
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="relative min-w-0">{body}</CardContent>
    </Card>
  );
}
