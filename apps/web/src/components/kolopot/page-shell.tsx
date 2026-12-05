import type { ReactNode } from "react";
import { SolanaProviders } from "./providers";

/** Mobile-first single-column page with the wallet providers. Plain on purpose (design pass is Prompt 10). */
export function PageShell({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <SolanaProviders>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5 py-8">
        <p className="text-sm font-semibold text-primary">Kolopot</p>
        {title ? <h1 className="text-2xl font-bold tracking-tight">{title}</h1> : null}
        {children}
      </main>
    </SolanaProviders>
  );
}

export function Notice({ tone = "muted", children }: { tone?: "muted" | "error" | "success"; children: ReactNode }) {
  const cls =
    tone === "error"
      ? "border-destructive/40 text-destructive"
      : tone === "success"
        ? "border-success/40 text-foreground bg-success/10"
        : "text-muted-foreground";
  return <div className={`rounded-xl border p-3 text-sm ${cls}`}>{children}</div>;
}
