"use client";

import { Database, Loader2 } from "lucide-react";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { api } from "@/lib/client/api";

interface SourceRow {
  id: string;
  label: string;
  endpoint: string;
  params: Record<string, string | number | boolean>;
  network?: string;
  status: "ok" | "unavailable" | "needs_key";
  fetchedAt: string | null;
  responseHash: string | null;
}

interface Sources {
  plan: "pro" | "demo" | "public";
  baseUrl: string;
  rows: SourceRow[];
}

const when = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
  timeZoneName: "short",
});

const PLAN: Record<Sources["plan"], string> = {
  pro: "CoinGecko Pro API",
  demo: "CoinGecko API (demo key)",
  public: "CoinGecko public API (no key)",
};

/**
 * "Where this data comes from": a drawer listing each CoinGecko call behind the numbers on
 * screen, with parameters, fetch time and a short response hash. Loaded only when opened.
 */
export function DataSources() {
  const [data, setData] = useState<Sources | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load(open: boolean) {
    if (!open) return;
    setError(null);
    api<Sources>("/api/sources").then(setData, (e: Error) =>
      setError(e.message),
    );
  }

  return (
    <Sheet onOpenChange={load}>
      <SheetTrigger className="flex min-h-11 w-fit items-center gap-1.5 text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground">
        <Database className="size-3.5" aria-hidden /> Where this data comes from
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Where this data comes from</SheetTitle>
          <SheetDescription>
            Money (who paid, the pot, turns) is read from the Kolopot program on
            Solana. Exchange rates and market data come from CoinGecko. Here is
            every CoinGecko call, when we last fetched it, and a fingerprint of
            the answer.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-6">
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {!data && !error ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
            </p>
          ) : null}
          {data ? (
            <>
              <p className="text-xs text-muted-foreground">
                Using the {PLAN[data.plan]} at{" "}
                <code className="font-mono">{data.baseUrl}</code>. Responses are
                cached (live prices 1 minute, on-chain data 5 minutes, history
                24 hours).
              </p>
              <ul className="flex flex-col gap-2">
                {data.rows.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-col gap-1.5 rounded-xl border bg-card p-3 text-sm"
                  >
                    <span className="font-semibold">{r.label}</span>
                    <code className="font-mono text-xs break-all">
                      GET {r.endpoint}
                    </code>
                    <code className="font-mono text-xs break-all text-muted-foreground">
                      {Object.entries(r.params)
                        .map(([k, v]) => `${k}=${String(v)}`)
                        .join("&")}
                    </code>
                    {r.network ? (
                      <span className="text-xs text-muted-foreground">
                        Network: {r.network} market data, not our devnet tokens.
                      </span>
                    ) : null}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {r.status === "ok" && r.fetchedAt
                        ? `Fetched ${when.format(new Date(r.fetchedAt))} · response ${r.responseHash}`
                        : r.status === "needs_key"
                          ? "Not available without a CoinGecko API key."
                          : "Unavailable right now."}
                    </span>
                  </li>
                ))}
              </ul>
              <a
                href="https://www.coingecko.com"
                target="_blank"
                rel="noreferrer"
                className="text-xs underline underline-offset-2"
              >
                Data provided by CoinGecko
              </a>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
