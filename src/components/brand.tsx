import { Scale } from "lucide-react";
import { cn } from "cn";

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={className}>
      <span className="text-brand">Mai</span>{" "}
      <span className="text-foreground">Balance</span>
    </span>
  );
}

export function Brand({ collapsed = false, compact = false }: { collapsed?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5" aria-label={collapsed ? "Mai Balance" : undefined}>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg bg-foreground text-background",
          compact && "size-5 rounded-md [&_svg]:size-3",
        )}
      >
        <Scale className="size-4" />
      </span>
      {!collapsed && <BrandName className="text-sm font-semibold tracking-tight" />}
    </div>
  );
}
