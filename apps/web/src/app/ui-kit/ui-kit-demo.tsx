"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import {
  CircleCheck,
  ExternalLink,
  Hourglass,
  Info,
  PiggyBank,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

/* ------------------------------------------------------------------ */
/* DEMO DATA ONLY. Real values come from the chain and CoinGecko later. */
/* ------------------------------------------------------------------ */
const DEMO_RATE_NGN_PER_USDC = 1357.1; // example figure; real rate comes from CoinGecko with a timestamp
const CONTRIBUTION_USDC = 10;

type Member = { name: string; initials: string; paid: boolean; received: boolean };

const startingMembers: Member[] = [
  { name: "Ada", initials: "AD", paid: true, received: true },
  { name: "Tunde", initials: "TU", paid: true, received: false },
  { name: "Ngozi", initials: "NG", paid: true, received: false },
  { name: "You", initials: "ME", paid: false, received: false },
];

// Example shape only — NOT real rates. The value card will plot CoinGecko history.
const demoChart = [
  { month: "Jan", rate: 1460 },
  { month: "Feb", rate: 1452 },
  { month: "Mar", rate: 1441 },
  { month: "Apr", rate: 1430 },
  { month: "May", rate: 1418 },
  { month: "Jun", rate: 1405 },
  { month: "Jul", rate: 1398 },
  { month: "Aug", rate: 1390 },
  { month: "Sep", rate: 1381 },
  { month: "Oct", rate: 1372 },
  { month: "Nov", rate: 1363 },
  { month: "Dec", rate: 1357 },
];

const ngn = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

function ToolTag({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
      Tool: {children}
    </p>
  );
}

export function UiKitDemo() {
  const [members, setMembers] = useState(startingMembers);
  const [paying, setPaying] = useState(false);
  const [releasedTo, setReleasedTo] = useState<string | null>(null);
  const released = releasedTo !== null;

  const paidCount = members.filter((m) => m.paid).length;
  const allPaid = paidCount === members.length;
  const potUsdc = CONTRIBUTION_USDC * members.length;
  const nextRecipient = members.find((m) => !m.received);

  // Sonner: toast.promise shows loading → success/error for one async action.
  function handlePay() {
    setPaying(true);
    const fakeTx = new Promise<void>((resolve) => setTimeout(resolve, 1800));
    toast.promise(fakeTx, {
      loading: "Sending your 10 USDC…",
      success: () => {
        setMembers((ms) => ms.map((m) => (m.name === "You" ? { ...m, paid: true } : m)));
        setPaying(false);
        return "Paid ✓ Confirmed on Solana (demo)";
      },
      error: "Payment failed — nothing was taken from your wallet",
    });
  }

  function handleRelease() {
    if (!nextRecipient) return;
    setReleasedTo(nextRecipient.name);
    setMembers((ms) => ms.map((m) => (m.name === nextRecipient.name ? { ...m, received: true } : m)));
    toast.success(`Pot released to ${nextRecipient.name} (demo)`);
  }

  function reset() {
    setMembers(startingMembers);
    setReleasedTo(null);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
      <div className="flex items-start gap-2 rounded-lg border border-dashed bg-muted/50 p-3 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          UI practice page. Everything here is demo data — no wallet, no chain, no real rates.
        </p>
      </div>

      {/* 1. shadcn Card + Badge + Button + Lucide icons */}
      <section className="space-y-2">
        <ToolTag>shadcn/ui Card · Badge · Button + Lucide icons</ToolTag>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardDescription className="flex items-center gap-1.5">
                <Users className="size-4" /> Balogun Market Ajo
              </CardDescription>
              <Badge variant="secondary">Round 2 of 4</Badge>
            </div>
            <CardTitle className="pt-2 text-4xl font-bold tracking-tight">
              {CONTRIBUTION_USDC} USDC
            </CardTitle>
            <CardDescription>
              ≈ {ngn.format(CONTRIBUTION_USDC * DEMO_RATE_NGN_PER_USDC)} at example rate
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Paid this round</span>
              <span className="font-medium">
                {paidCount} of {members.length}
              </span>
            </div>
            {/* shadcn Progress (Radix under the hood) */}
            <Progress value={(paidCount / members.length) * 100} />
          </CardContent>
          <CardFooter className="flex-col gap-2">
            {!members.find((m) => m.name === "You")?.paid ? (
              <Button size="lg" className="w-full" onClick={handlePay} disabled={paying}>
                <Wallet /> {paying ? "Waiting for wallet…" : "Pay my share"}
              </Button>
            ) : allPaid && !released ? (
              <Button size="lg" variant="accent" className="w-full" onClick={handleRelease}>
                <PiggyBank /> Release the pot ({potUsdc} USDC)
              </Button>
            ) : (
              <Button size="lg" variant="outline" className="w-full" onClick={reset}>
                Reset demo
              </Button>
            )}
            <Button variant="link" size="sm" className="text-muted-foreground">
              View on Solana Explorer <ExternalLink />
            </Button>
          </CardFooter>
        </Card>
      </section>

      {/* 2. Motion: animate the paid/waiting state change */}
      <section className="space-y-2">
        <ToolTag>shadcn Avatar + Motion (animated status change)</ToolTag>
        <Card className="gap-0 py-2">
          {members.map((m, i) => (
            <div
              key={m.name}
              className="flex items-center gap-3 border-b px-5 py-3 last:border-b-0"
            >
              <span className="w-4 text-xs text-muted-foreground">{i + 1}</span>
              <Avatar>
                <AvatarFallback>{m.initials}</AvatarFallback>
              </Avatar>
              <span className="flex-1 font-medium">{m.name}</span>
              {m.received ? (
                <Badge variant="secondary">Received</Badge>
              ) : m === nextRecipient ? (
                <Badge variant="accent">
                  <Sparkles /> Next
                </Badge>
              ) : null}
              {/* AnimatePresence lets the old icon animate out and the new one animate in */}
              <AnimatePresence mode="wait" initial={false}>
                {m.paid ? (
                  <motion.span
                    key="paid"
                    initial={{ scale: 0, rotate: -90 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0 }}
                    transition={{ type: "spring", stiffness: 400, damping: 18 }}
                    className="text-success"
                    aria-label="Paid"
                  >
                    <CircleCheck className="size-5" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="waiting"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    className="text-warning"
                    aria-label="Waiting"
                  >
                    <Hourglass className="size-5" />
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          ))}
        </Card>
      </section>

      {/* 3. Motion: one celebration moment */}
      <AnimatePresence>
        {released && (
          <motion.section
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className="space-y-2"
          >
            <ToolTag>Motion (payout celebration)</ToolTag>
            <Card className="items-center border-primary/30 bg-primary/5 text-center">
              <CardContent className="space-y-1">
                <PiggyBank className="mx-auto size-10 text-primary" />
                <p className="text-2xl font-bold">{potUsdc} USDC sent</p>
                <p className="text-muted-foreground">to {releasedTo}. Round 3 starts now.</p>
              </CardContent>
            </Card>
          </motion.section>
        )}
      </AnimatePresence>

      {/* 4. Recharts */}
      <section className="space-y-2">
        <ToolTag>Recharts (value card chart)</ToolTag>
        <Card>
          <CardHeader>
            <CardTitle>₦ per USDC</CardTitle>
            <CardDescription>Example shape only — not real rates</CardDescription>
          </CardHeader>
          <CardContent className="h-56 px-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={demoChart} margin={{ left: 8, right: 12, top: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis
                  domain={["dataMin - 20", "dataMax + 20"]}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={44}
                />
                <Tooltip
                  formatter={(v) => [ngn.format(Number(v)), "per USDC"]}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "var(--popover)",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="rate"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
          <CardFooter>
            <p className="text-xs text-muted-foreground">
              Real version: “Data provided by CoinGecko”, with the rate time.
            </p>
          </CardFooter>
        </Card>
      </section>
    </main>
  );
}
