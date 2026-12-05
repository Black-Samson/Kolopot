"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client/api";
import type { RateWindowJson } from "@/lib/server/value";

type Window = RateWindowJson["window"];
const WINDOWS: Array<{ key: Window; label: string }> = [
  { key: "3m", label: "3M" },
  { key: "1y", label: "1Y" },
  { key: "3y", label: "3Y" },
  { key: "max", label: "All" },
];

const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const ngnShort = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const dayFmt = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const axisFmt = (long: boolean) =>
  new Intl.DateTimeFormat("en-NG", long ? { month: "short", year: "2-digit", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });

/** ₦ per USDC line chart with 3M / 1Y / 3Y / All toggles. Data is CoinGecko's, as fetched. */
export function RateChart({ initial }: { initial: RateWindowJson }) {
  const [windows, setWindows] = useState<Partial<Record<Window, RateWindowJson>>>({ [initial.window]: initial });
  const [active, setActive] = useState<Window>(initial.window);
  const [loading, setLoading] = useState<Window | null>(null);
  const data = windows[active] ?? initial;

  async function pick(w: Window) {
    if (windows[w]) return setActive(w);
    setLoading(w);
    try {
      const d = await api<RateWindowJson>(`/api/rates/history?window=${w}`);
      setWindows((prev) => ({ ...prev, [w]: d }));
      setActive(w);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't load that window.");
    } finally {
      setLoading(null);
    }
  }

  const rows = data.points.map(([t, v]) => ({ t, v }));
  const long = active !== "3m";
  const xFmt = axisFmt(long);

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Time window" className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
        {WINDOWS.map((w) => (
          <Button
            key={w.key}
            variant="ghost"
            aria-pressed={active === w.key}
            disabled={loading !== null}
            onClick={() => pick(w.key)}
            className="h-10 rounded-lg text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-sm aria-pressed:hover:bg-primary"
          >
            {loading === w.key ? "…" : w.label}
          </Button>
        ))}
      </div>

      {data.summary ? (
        <div className="flex items-end justify-between gap-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">{dayFmt.format(new Date(`${data.summary.start.date}T00:00:00Z`))}</p>
            <p className="font-heading text-lg font-semibold tabular-nums">{ngn.format(data.summary.start.ngn)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">{dayFmt.format(new Date(`${data.summary.end.date}T00:00:00Z`))}</p>
            <p className="font-heading text-lg font-semibold tabular-nums">{ngn.format(data.summary.end.ngn)}</p>
          </div>
        </div>
      ) : null}

      <div className="h-56 w-full" aria-label="Chart of naira per USDC" role="img">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t: number) => xFmt.format(new Date(t))}
              tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => ngnShort.format(v)}
              tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              width={64}
            />
            <Tooltip
              cursor={{ stroke: "var(--color-muted-foreground)", strokeDasharray: "3 3" }}
              contentStyle={{
                background: "var(--color-popover)",
                border: "1px solid var(--color-border)",
                borderRadius: 8,
                color: "var(--color-popover-foreground)",
                fontSize: 12,
              }}
              labelFormatter={(t) => dayFmt.format(new Date(Number(t)))}
              formatter={(v) => [ngn.format(Number(v)), "1 USDC"]}
            />
            <Line type="monotone" dataKey="v" stroke="var(--color-chart-1)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="text-sm leading-relaxed">{data.summary?.sentence ?? "Not enough data in this window to describe it."}</p>

      <details className="text-xs text-muted-foreground">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">Show the numbers</summary>
        <table className="mt-1 w-full tabular-nums">
          <thead>
            <tr>
              <th className="text-left font-medium">Day (UTC)</th>
              <th className="text-right font-medium">₦ per USDC</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().slice(0, 60).map((r) => (
              <tr key={r.t}>
                <td>{dayFmt.format(new Date(r.t))}</td>
                <td className="text-right">{ngn.format(r.v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 60 ? <p className="mt-1">Latest 60 of {rows.length} points.</p> : null}
      </details>
    </div>
  );
}
