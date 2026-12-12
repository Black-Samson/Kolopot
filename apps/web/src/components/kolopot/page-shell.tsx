import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { SolanaProviders } from "./providers";
import { SiteFooter, SiteHeader } from "./site-header";

export { Brand } from "./brand";

/**
 * Every page: the site header, then the content. "narrow" for single tasks (one column, up to
 * 42rem), "wide" for pages with two or three columns on a computer. Phones always get one
 * column, safe areas respected, and room at the bottom for a sticky action bar.
 */
export function PageShell({
  title,
  subtitle,
  width = "narrow",
  children,
}: {
  title?: string;
  subtitle?: ReactNode;
  width?: "narrow" | "wide";
  children: ReactNode;
}) {
  return (
    <SolanaProviders>
      <SiteHeader />
      <main
        className={cn(
          "page-x mx-auto flex w-full flex-1 flex-col gap-4 pt-6 lg:gap-6 lg:pt-10",
          width === "wide" ? "max-w-6xl" : "max-w-2xl",
        )}
      >
        {title ? (
          <div className="flex flex-col gap-1 pb-1">
            <h1 className="text-2xl font-bold lg:text-4xl">{title}</h1>
            {subtitle ? <p className="max-w-prose text-sm text-muted-foreground lg:text-base">{subtitle}</p> : null}
          </div>
        ) : null}
        {children}
      </main>
      <SiteFooter />
    </SolanaProviders>
  );
}

/** A plain-English message block. Success and error carry an icon in the caller, never colour alone. */
export function Notice({ tone = "muted", children }: { tone?: "muted" | "error" | "success"; children: ReactNode }) {
  const cls =
    tone === "error"
      ? "border-destructive/40 bg-destructive/5 text-foreground"
      : tone === "success"
        ? "border-success/40 bg-success/10 text-foreground"
        : "bg-card text-muted-foreground";
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cn("rounded-xl border p-4 text-sm leading-relaxed", cls)}>
      {children}
    </div>
  );
}

/** Rounded white card (raised dark card in dark mode) with 20px padding. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-xs", className)}>{children}</section>;
}

/**
 * The page's main action, kept in reach of the thumb: sticks to the bottom of the screen and
 * clears the iPhone home bar. On a computer it sits in place. At most one primary button.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:mt-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}
