import { Target } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { GOAL_CATEGORY_LABELS, type CircleJson, type GoalJson } from "@/lib/client/api";

const dateFmt = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The circle's savings goal (optional labels the admin chose) with progress read from the
 * chain: how many of the circle's pots have been paid out. Shows nothing if there's no goal.
 */
export function GoalProgress({ goal, circle, now = new Date() }: { goal: GoalJson | null; circle: CircleJson; now?: Date }) {
  if (!goal) return null;
  const paidOut = circle.status === "open" ? 0 : Math.min(circle.currentRound, circle.totalRounds);
  const pct = circle.totalRounds > 0 ? Math.round((paidOut / circle.totalRounds) * 100) : 0;
  const target = goal.targetDate ? new Date(`${goal.targetDate}T00:00:00Z`) : null;
  const daysLeft = target ? Math.ceil((target.getTime() - now.getTime()) / 86_400_000) : null;
  const title = goal.label ?? (goal.category ? GOAL_CATEGORY_LABELS[goal.category] : "Savings goal");

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Target className="size-4.5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="font-semibold break-words">Saving for: {title}</p>
          <p className="text-sm text-muted-foreground">
            {goal.category && goal.label ? `${GOAL_CATEGORY_LABELS[goal.category]}. ` : ""}
            {target
              ? daysLeft !== null && daysLeft >= 0
                ? `Target ${dateFmt.format(target)}, ${daysLeft === 0 ? "today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}.`
                : `Target date ${dateFmt.format(target)} has passed.`
              : null}
          </p>
        </div>
      </div>
      <Progress value={pct} aria-label={`${paidOut} of ${circle.totalRounds} pots paid out`} />
      <p className="text-sm text-muted-foreground tabular-nums">
        {circle.status === "open"
          ? `Starts when all ${circle.maxMembers} seats are taken.`
          : `${paidOut} of ${circle.totalRounds} pots paid out (${pct}%), read from Solana.`}
      </p>
    </section>
  );
}
