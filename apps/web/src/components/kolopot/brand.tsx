import { HandCoins } from "lucide-react";
import { cn } from "@/lib/utils";

/** The Kolopot wordmark: a small green tile with the coins-in-hand mark. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-heading text-base font-semibold text-foreground", className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <HandCoins className="size-4.5" aria-hidden />
      </span>
      Kolopot
    </span>
  );
}
