// PNG status card for a circle (next/og): name, round, who has paid, pot in USDC and ₦, rate
// time and CoinGecko attribution. Admins save it and paste it into WhatsApp; /card sends it to
// the Telegram group. Everything is read from the chain at request time.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatNgn, formatRateAsOf, formatUsdcWithUnit, usdcToNgn } from "@kolopot/core";
import type { CircleJson, MemberJson, RateJson } from "@/lib/client/api";
import { circlePayload } from "@/lib/server/circle-payload";
import { fail, serverError } from "@/lib/server/http";
import { parseKey, TxRefused } from "@/lib/server/tx";

// ₦ isn't in Geist; setting whole ₦ strings in DejaVu keeps the digits and spacing consistent.
const NAIRA_FONT = "DejaVu Sans";

const WIDTH = 1080;
const HEIGHT = 1080;

// Satori can't read CSS variables or oklch(), so these are the :root tokens from
// src/app/globals.css (copied as-is; keep them in step) converted to rgb() below.
const TOKENS = {
  background: [0.985, 0.006, 85],
  foreground: [0.22, 0.02, 260],
  card: [1, 0, 0],
  primary: [0.52, 0.13, 160],
  primaryForeground: [0.99, 0, 0],
  muted: [0.95, 0.01, 85],
  mutedForeground: [0.5, 0.02, 260],
  accent: [0.8, 0.14, 75],
  accentForeground: [0.25, 0.04, 60],
  border: [0.91, 0.01, 85],
} as const;

/** oklch(L C h) → "rgb(r, g, b)" (OKLab → linear sRGB → sRGB, clamped). */
function oklchToRgb([L, C, h]: readonly [number, number, number]): string {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const [r, g, bl] = lin.map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255);
  });
  return `rgb(${r}, ${g}, ${bl})`;
}

const T = Object.fromEntries(Object.entries(TOKENS).map(([k, v]) => [k, oklchToRgb(v)])) as Record<keyof typeof TOKENS, string>;

// Geist for the look; DejaVu Sans as the fallback for glyphs Geist lacks (₦ is one).
const FONT_FILES = [
  { name: "Geist", file: "Geist-Regular.ttf", weight: 400 },
  { name: "Geist", file: "Geist-Bold.ttf", weight: 700 },
  { name: "DejaVu Sans", file: "DejaVuSans.ttf", weight: 400 },
  { name: "DejaVu Sans", file: "DejaVuSans-Bold.ttf", weight: 700 },
] as const;

let fonts: Promise<Array<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }>> | undefined;
const loadFonts = () =>
  (fonts ??= Promise.all(
    FONT_FILES.map(async (f) => ({
      name: f.name,
      data: await readFile(join(process.cwd(), "assets/fonts", f.file)),
      weight: f.weight,
      style: "normal" as const,
    })),
  ));

export async function GET(_req: Request, ctx: RouteContext<"/api/og/status/[circle]">): Promise<Response> {
  const { circle } = await ctx.params;
  try {
    parseKey(circle, "circle address");
    const [data, fontList] = await Promise.all([circlePayload(circle), loadFonts()]);
    if (!data) return fail(404, "We couldn't find this circle.");
    return new ImageResponse(<Card name={data.name} circle={data.circle} rate={data.rate} testToken={data.testToken} />, {
      width: WIDTH,
      height: HEIGHT,
      fonts: fontList,
      // Short: payments change it. Telegram fetches with a fresh query string each time.
      headers: { "cache-control": "public, max-age=30" },
    });
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message);
    return serverError("GET /api/og/status/[circle]", e);
  }
}

function Card({ name, circle: c, rate, testToken }: { name: string | null; circle: CircleJson; rate: RateJson | null; testToken: boolean }) {
  const paid = c.members.filter((m) => m.paid).length;
  const pot = BigInt(c.potSize);
  const line =
    c.status === "open"
      ? `Filling up: ${c.members.length} of ${c.maxMembers} seats taken`
      : c.status === "active"
        ? `Round ${c.currentRound + 1} of ${c.totalRounds} · ${paid} of ${c.members.length} paid`
        : `Finished: all ${c.totalRounds} rounds done`;
  const seats: Array<MemberJson | null> = [...c.members, ...Array.from({ length: c.status === "open" ? c.seatsLeft : 0 }, () => null)];
  const size = seats.length <= 4 ? 210 : seats.length <= 10 ? 150 : 120;

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: T.background, padding: 64, fontFamily: "Geist, DejaVu Sans", color: T.foreground }}>
      {/* Kolopot mark */}
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ width: 56, height: 56, borderRadius: 14, background: T.primary, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ width: 10, height: 10, borderRadius: 999, background: T.accent, display: "flex" }} />
            <div style={{ width: 30, height: 20, background: T.primaryForeground, borderRadius: "4px 4px 10px 10px", marginTop: 3, display: "flex" }} />
          </div>
        </div>
        <div style={{ fontSize: 34, fontWeight: 700, color: T.primary }}>Kolopot</div>
        {testToken ? (
          <div style={{ marginLeft: "auto", fontSize: 24, color: T.mutedForeground, border: `2px solid ${T.border}`, borderRadius: 999, padding: "6px 18px" }}>
            Test circle · devnet tokens
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 40, background: T.card, borderRadius: 32, border: `2px solid ${T.border}`, padding: 48, flexGrow: 1 }}>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>{name ?? "Savings circle"}</div>
        <div style={{ fontSize: 32, color: T.mutedForeground, marginTop: 12 }}>{line}</div>
        {c.status === "active" ? (
          <div style={{ display: "flex", height: 14, borderRadius: 999, background: T.muted, marginTop: 20 }}>
            <div style={{ display: "flex", width: `${(paid / Math.max(c.members.length, 1)) * 100}%`, borderRadius: 999, background: T.primary }} />
          </div>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", marginTop: 32 }}>
          <div style={{ fontSize: 26, color: T.mutedForeground }}>Pot each round</div>
          <div style={{ fontSize: 80, fontWeight: 700, letterSpacing: -2 }}>{formatUsdcWithUnit(pot)}</div>
          <div style={{ fontSize: 36, color: T.mutedForeground, fontFamily: NAIRA_FONT }}>
            {rate ? `≈ ${formatNgn(usdcToNgn(pot, rate.ngnPerUsdc))}` : "₦ value unavailable right now"}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: "auto", paddingTop: 32 }}>
          {seats.map((m, i) => (m ? <Seat key={m.wallet} m={m} active={c.status === "active"} size={size} /> : <EmptySeat key={`e${i}`} size={size} />))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 28, fontSize: 22, color: T.mutedForeground }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {rate ? (
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ fontFamily: NAIRA_FONT }}>{`₦ at ${formatNgn(rate.ngnPerUsdc)}`}</span>
              <span>{`per USDC, ${formatRateAsOf(new Date(rate.asOf))}`}</span>
            </div>
          ) : null}
          {rate ? <div>Data provided by CoinGecko · coingecko.com</div> : null}
        </div>
        <div style={{ fontWeight: 700 }}>kolopot.vercel.app</div>
      </div>
    </div>
  );
}

function Seat({ m, active, size }: { m: MemberJson; active: boolean; size: number }) {
  const done = active && m.paid;
  const label = m.username ? `@${m.username}` : `${m.wallet.slice(0, 4)}…${m.wallet.slice(-4)}`;
  const state = active ? (m.paid ? "Paid" : "Waiting") : m.received ? "Received" : "";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: size + 20 }}>
      <div
        style={{
          width: size * 0.6,
          height: size * 0.6,
          borderRadius: 999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: size * 0.22,
          fontWeight: 700,
          background: done ? T.primary : T.muted,
          color: done ? T.primaryForeground : T.mutedForeground,
          border: m.isNextRecipient ? `5px solid ${T.accent}` : done ? `5px solid ${T.primary}` : `3px dashed ${T.mutedForeground}`,
        }}
      >
        {initials(m)}
      </div>
      <div style={{ fontSize: size > 160 ? 24 : 20, marginTop: 8, maxWidth: size + 20, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{label}</div>
      <div style={{ fontSize: size > 160 ? 24 : 20, fontWeight: 700, color: m.isNextRecipient ? T.accentForeground : done ? T.primary : T.mutedForeground }}>
        {m.isNextRecipient ? `Next · ${state}` : state}
      </div>
    </div>
  );
}

function EmptySeat({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: size + 20 }}>
      <div style={{ width: size * 0.6, height: size * 0.6, borderRadius: 999, border: `3px dashed ${T.border}`, display: "flex" }} />
      <div style={{ fontSize: 20, marginTop: 8, color: T.mutedForeground }}>Open seat</div>
    </div>
  );
}

function initials(m: MemberJson): string {
  if (m.username) return m.username.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
  return m.wallet.slice(0, 2).toUpperCase();
}
