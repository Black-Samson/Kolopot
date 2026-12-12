"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { setThemePref, useThemePref, type ThemePref } from "@/lib/client/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemePref; label: string; Icon: LucideIcon }[] = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

/** System / Light / Dark, remembered in this browser. `labels` shows the words (in the menu). */
export function ThemeToggle({ labels = false, className }: { labels?: boolean; className?: string }) {
  const pref = useThemePref();
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("inline-flex items-center gap-0.5 rounded-lg border bg-card p-0.5", className)}>
      {OPTIONS.map(({ value, label, Icon }) => {
        const on = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setThemePref(value)}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              labels ? "flex-1 px-3" : "w-9",
              on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {labels ? label : null}
          </button>
        );
      })}
    </div>
  );
}
