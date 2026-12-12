import { Check, HandCoins } from "lucide-react";
import { cn } from "@/lib/utils";

// The hero picture: members sit in a ring, the pot in the middle, and each round it goes to the
// next seat in join order. An illustration only: no names or amounts, so nothing to mistake
// for real data.
const SEATS = 6;
const CURRENT = 2; // seats 1 and 2 have had their turn; seat 3 gets this round's pot

export function RotationArt({ className }: { className?: string }) {
  return (
    <figure className={cn("flex flex-col items-center gap-4", className)}>
      <div
        role="img"
        aria-label="Illustration: six members sit in a ring around the pot. Seats 1 and 2 have received it; this round it goes to seat 3."
        className="relative aspect-square w-full"
      >
        <div className="absolute inset-[11%] rounded-full border-2 border-dashed border-primary/30" aria-hidden />
        <div className="absolute inset-[24%] rounded-full bg-primary/8" aria-hidden />
        <div
          className="absolute inset-[33%] flex flex-col items-center justify-center gap-1 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/20"
          aria-hidden
        >
          <HandCoins className="size-[28%]" />
          <span className="font-heading text-sm font-semibold sm:text-base">The pot</span>
        </div>
        {Array.from({ length: SEATS }, (_, i) => {
          const angle = (i / SEATS) * 2 * Math.PI - Math.PI / 2;
          const x = 50 + 39 * Math.cos(angle);
          const y = 50 + 39 * Math.sin(angle);
          const state = i < CURRENT ? "done" : i === CURRENT ? "now" : "waiting";
          return (
            <span
              key={i}
              aria-hidden
              style={{ left: `${x}%`, top: `${y}%` }}
              className={cn(
                "absolute flex size-[17%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-heading text-base font-bold sm:text-lg",
                state === "done" && "border-primary bg-card text-primary",
                state === "now" && "size-[21%] border-accent bg-accent text-accent-foreground shadow-lg shadow-accent/30",
                state === "waiting" && "border-border bg-card text-muted-foreground",
              )}
            >
              {state === "done" ? <Check className="size-[45%]" strokeWidth={3} /> : i + 1}
            </span>
          );
        })}
      </div>
      <figcaption className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border-2 border-primary" aria-hidden /> Had their turn
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-accent" aria-hidden /> Gets this round&apos;s pot
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border-2 border-border" aria-hidden /> Waiting, in join order
        </span>
      </figcaption>
    </figure>
  );
}
