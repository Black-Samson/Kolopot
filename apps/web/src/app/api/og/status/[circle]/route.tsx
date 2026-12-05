// PNG status card for a circle (next/og): name, round, who has paid, pot in ₦ and USDC, rate
// time and CoinGecko attribution. Admins save it and paste it into WhatsApp; /card sends it to
// the Telegram group. Everything is read from the chain at request time.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { COINGECKO_ATTRIBUTION, formatNgn, formatRateAsOf, formatUsdcWithUnit, usdcToNgn } from "@kolopot/core";
import type { CircleJson, MemberJson, RateJson } from "@/lib/client/api";
import { circlePayload } from "@/lib/server/circle-payload";
import { fail, serverError } from "@/lib/server/http";
import { parseKey, TxRefused } from "@/lib/server/tx";

const WIDTH = 1080;
const HEIGHT = 1080;

// Satori can't read CSS variables or oklch(), so these are the light-mode :root tokens from
// src/app/globals.css (copied as-is; keep them in step) converted to rgb() below. The picture is
// always light: it gets pasted into chats with either theme.
const TOKENS = {
  background: [0.975, 0.008, 80],
  foreground: [0.24, 0.02, 50],
  card: [1, 0, 0],
  primary: [0.48, 0.11, 165],
  primaryForeground: [0.99, 0.005, 85],
  muted: [0.945, 0.008, 80],
  mutedForeground: [0.5, 0.02, 60],
  accent: [0.83, 0.13, 78],
  accentForeground: [0.28, 0.05, 60],
  success: [0.52, 0.13, 150],
  warning: [0.8, 0.15, 72],
  warningForeground: [0.28, 0.06, 55],
  border: [0.91, 0.01, 80],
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

// The app's own fonts (static TTFs, OFL): Lexend for headings and amounts, Source Sans 3 for
// text. Both carry the ₦ sign, so no fallback font is needed.
const FONT_FILES = [
  { name: "Lexend", file: "Lexend-SemiBold.ttf", weight: 600 },
  { name: "Lexend", file: "Lexend-Bold.ttf", weight: 700 },
  { name: "Source Sans 3", file: "SourceSans3-Regular.ttf", weight: 400 },
  { name: "Source Sans 3", file: "SourceSans3-SemiBold.ttf", weight: 600 },
] as const;

let fonts: Promise<Array<{ name: string; data: Buffer; weight: 400 | 600 | 700; style: "normal" }>> | undefined;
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

const HEADING = "Lexend";

function Card({ name, circle: c, rate, testToken }: { name: string | null; circle: CircleJson; rate: RateJson | null; testToken: boolean }) {
  const paid = c.members.filter((m) => m.paid).length;
  const pot = BigInt(c.potSize);
  const line =
    c.status === "open"
      ? `Filling up: ${c.members.length} of ${c.maxMembers} seats taken`
      : c.status === "active"
        ? `Round ${c.currentRound + 1} of ${c.totalRounds}`
        : `Finished: all ${c.totalRounds} rounds done`;
  const seats: Array<MemberJson | null> = [...c.members, ...Array.from({ length: c.status === "open" ? c.seatsLeft : 0 }, () => null)];
  const size = seats.length <= 4 ? 200 : seats.length <= 10 ? 150 : 120;
  const status =
    c.status === "open"
      ? { text: "Filling up", bg: T.warning, fg: T.warningForeground }
      : c.status === "active"
        ? { text: "Active", bg: T.primary, fg: T.primaryForeground }
        : { text: "Finished", bg: T.muted, fg: T.foreground };

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: T.background, padding: 60, fontFamily: "Source Sans 3", color: T.foreground }}>
      {/* Kolopot mark: the green tile with coins in a hand, as in the app header. */}
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: T.primary, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <HandCoinsMark color={T.primaryForeground} size={36} />
        </div>
        <div style={{ fontFamily: HEADING, fontSize: 38, fontWeight: 600 }}>Kolopot</div>
        {testToken ? (
          <div style={{ marginLeft: "auto", fontSize: 24, color: T.mutedForeground, border: `2px solid ${T.border}`, borderRadius: 999, padding: "6px 20px", background: T.card }}>
            Test circle · devnet tokens
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 36, background: T.card, borderRadius: 36, border: `2px solid ${T.border}`, padding: 52, flexGrow: 1 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 24 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: HEADING, fontSize: 60, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1 }}>{name ?? "Savings circle"}</div>
            <div style={{ fontSize: 32, color: T.mutedForeground, marginTop: 8 }}>{line}</div>
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 600, borderRadius: 999, padding: "8px 22px", background: status.bg, color: status.fg }}>{status.text}</div>
        </div>

        {/* ₦ big first, the exact USDC under it. */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 34 }}>
          <div style={{ fontSize: 28, color: T.mutedForeground }}>Pot each round</div>
          {rate ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontFamily: HEADING, fontSize: 96, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05, marginTop: 6 }}>
                {formatNgn(usdcToNgn(pot, rate.ngnPerUsdc))}
              </div>
              <div style={{ fontSize: 34, fontWeight: 600, color: T.mutedForeground, marginTop: 6 }}>{formatUsdcWithUnit(pot)}</div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontFamily: HEADING, fontSize: 96, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05, marginTop: 6 }}>{formatUsdcWithUnit(pot)}</div>
              <div style={{ fontSize: 34, color: T.mutedForeground, marginTop: 6 }}>₦ value unavailable right now</div>
            </div>
          )}
        </div>

        {c.status === "active" ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
              <span style={{ fontWeight: 600 }}>{`${paid} of ${c.members.length} paid`}</span>
              <span style={{ color: c.roundComplete ? T.success : T.mutedForeground, fontWeight: c.roundComplete ? 600 : 400 }}>
                {c.roundComplete ? "All in" : `${c.members.length - paid} to go`}
              </span>
            </div>
            <div style={{ display: "flex", height: 16, borderRadius: 999, background: T.muted, marginTop: 12 }}>
              <div style={{ display: "flex", width: `${(paid / Math.max(c.members.length, 1)) * 100}%`, borderRadius: 999, background: T.primary }} />
            </div>
          </div>
        ) : null}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: "auto", paddingTop: 30 }}>
          {seats.map((m, i) => (m ? <Seat key={m.wallet} m={m} active={c.status === "active"} size={size} /> : <EmptySeat key={`e${i}`} size={size} />))}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 26, fontSize: 23, color: T.mutedForeground }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {rate ? <div>{`₦ at ${formatNgn(rate.ngnPerUsdc)} per USDC, ${formatRateAsOf(new Date(rate.asOf))}`}</div> : null}
          {rate ? <div>{`${COINGECKO_ATTRIBUTION.text} · coingecko.com`}</div> : null}
        </div>
        <div style={{ fontFamily: HEADING, fontWeight: 600, color: T.primary }}>kolopot.vercel.app</div>
      </div>
    </div>
  );
}

/** Lucide's hand-coins icon, drawn as plain SVG paths (Satori renders inline SVG). */
function HandCoinsMark({ color, size }: { color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17" />
      <path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9" />
      <path d="m2 16 6 6" />
      <circle cx="16" cy="9" r="2.9" />
      <circle cx="6" cy="5" r="3" />
    </svg>
  );
}

function Seat({ m, active, size }: { m: MemberJson; active: boolean; size: number }) {
  const done = active && m.paid;
  const label = m.username ? `@${m.username}` : `${m.wallet.slice(0, 4)}…${m.wallet.slice(-4)}`;
  const state = active ? (m.paid ? "Paid" : "Waiting") : m.received ? "Received" : "";
  const avatar = size * 0.6;
  const text = size > 160 ? 24 : 20;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: size + 16 }}>
      <div
        style={{
          width: avatar,
          height: avatar,
          borderRadius: 999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: HEADING,
          fontSize: size * 0.2,
          fontWeight: 600,
          background: m.isNextRecipient ? T.accent : done ? T.primary : T.muted,
          color: m.isNextRecipient ? T.accentForeground : done ? T.primaryForeground : T.mutedForeground,
          border: done && m.isNextRecipient ? `5px solid ${T.primary}` : `3px solid ${T.card}`,
        }}
      >
        {initials(m)}
      </div>
      <div style={{ fontSize: text, fontWeight: 600, marginTop: 8, maxWidth: size + 16, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{label}</div>
      {state || m.isNextRecipient ? (
        <div
          style={{
            display: "flex",
            fontSize: text - 2,
            fontWeight: 600,
            marginTop: 4,
            borderRadius: 999,
            padding: "2px 12px",
            background: done ? T.primary : T.muted,
            color: done ? T.primaryForeground : T.mutedForeground,
          }}
        >
          {m.isNextRecipient ? (state ? `Next · ${state}` : "Next") : state}
        </div>
      ) : null}
    </div>
  );
}

function EmptySeat({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: size + 16 }}>
      <div style={{ width: size * 0.6, height: size * 0.6, borderRadius: 999, border: `3px dashed ${T.border}`, display: "flex" }} />
      <div style={{ fontSize: 20, marginTop: 8, color: T.mutedForeground }}>Open seat</div>
    </div>
  );
}

function initials(m: MemberJson): string {
  if (m.username) return m.username.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
  return m.wallet.slice(0, 2).toUpperCase();
}
