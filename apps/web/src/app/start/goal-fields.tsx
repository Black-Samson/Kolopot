"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GOAL_CATEGORY_LABELS, type GoalCategory } from "@/lib/client/api";

export interface GoalValue {
  label?: string;
  category?: GoalCategory;
  targetDate?: string;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Optional savings goal: what it's for, a category, and a target date. Collapsed by default. */
export function GoalFields({ onChange }: { onChange: (g: GoalValue | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<GoalCategory | undefined>();
  const [date, setDate] = useState("");

  useEffect(() => {
    const g: GoalValue = {
      label: label.trim() || undefined,
      category,
      targetDate: date || undefined,
    };
    onChange(g.label || g.category || g.targetDate ? g : undefined);
  }, [label, category, date, onChange]);

  return (
    <section className="flex flex-col rounded-xl border bg-card shadow-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-between gap-3 rounded-xl p-5 text-left focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex flex-col">
          <span className="font-semibold">Add a savings goal</span>
          <span className="text-sm text-muted-foreground">Optional. Shown to members with a progress bar.</span>
        </span>
        <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? (
        <div className="flex flex-col gap-5 border-t p-5">
          <div className="flex flex-col gap-2">
            <Label>What is it for?</Label>
            <div role="group" aria-label="Goal category" className="flex flex-wrap gap-2">
              {(Object.keys(GOAL_CATEGORY_LABELS) as GoalCategory[]).map((c) => (
                <Button
                  key={c}
                  type="button"
                  variant="outline"
                  aria-pressed={category === c}
                  onClick={() => setCategory(category === c ? undefined : c)}
                  className="rounded-full aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary"
                >
                  {GOAL_CATEGORY_LABELS[c]}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="goal-label">Goal name</Label>
            <Input
              id="goal-label"
              className="h-12 text-base"
              maxLength={80}
              value={label}
              placeholder="e.g. Shop rent for 2027"
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="goal-date">Target date</Label>
            <Input id="goal-date" type="date" className="h-12 text-base" min={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
