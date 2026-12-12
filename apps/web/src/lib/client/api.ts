// Browser-side types and fetch helper for Kolopot's API routes. Amounts arrive as strings
// (base units) and stay integers (bigint) until they're displayed.

export interface RateJson {
  ngnPerUsdc: number;
  /** 1 USDC in each display currency CoinGecko returned (NGN always present). */
  perUsdc?: Partial<Record<"ngn" | "zar" | "usd" | "gbp" | "eur", number>>;
  asOf: string;
  attribution: { text: string; url: string };
  /** The CoinGecko call behind this rate and when we fetched it. */
  source?: { endpoint: string; params: Record<string, string | boolean>; fetchedAt: string };
}

export interface MemberJson {
  wallet: string;
  slot: number;
  paid: boolean;
  received: boolean;
  isNextRecipient: boolean;
  /** Telegram @username if they linked and have one. */
  username: string | null;
}

export interface CircleJson {
  address: string;
  admin: string;
  mint: string;
  status: "open" | "active" | "completed";
  contributionAmount: string;
  maxMembers: number;
  members: MemberJson[];
  seatsLeft: number;
  currentRound: number;
  totalRounds: number;
  waitingOn: string[];
  roundComplete: boolean;
  nextRecipient: string | null;
  potSize: string;
  periodSeconds: number;
  /** ISO time the current round started (null until the circle fills). */
  roundStartedAt: string | null;
}

export type GoalCategory = "rent" | "school_fees" | "business" | "wedding" | "other";

export const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  rent: "Rent",
  school_fees: "School fees",
  business: "Business",
  wedding: "Wedding",
  other: "Other",
};

export interface GoalJson {
  label: string | null;
  category: GoalCategory | null;
  /** YYYY-MM-DD */
  targetDate: string | null;
}

export interface CirclePayload {
  circle: CircleJson;
  name: string | null;
  goal: GoalJson | null;
  isPrivate: boolean;
  /** Private circle and this viewer isn't a proven member: wallets read "Member N". */
  redacted: boolean;
  /** Attached to a Telegram group. */
  hasChat: boolean;
  rate: RateJson | null;
  testToken: boolean;
  /** What the circle saves in. */
  token: TokenJson;
  /** cNGN market price vs ₦1 (only for cNGN circles; null if unavailable). */
  peg: PegJson | null;
  faucetEnabled: boolean;
}

export interface TokenJson {
  kind: "usdc" | "cngn";
  /** "USDC", "test USDC", "test cNGN". */
  label: string;
  test: boolean;
}

export interface PegJson {
  ngnPerCngn: number;
  usdPerCngn: number;
  deviationPct: number;
  asOf: string;
  attribution: { text: string; url: string };
  source: { endpoint: string; params: Record<string, string | boolean>; fetchedAt: string };
}

export interface BuiltTxJson {
  transaction: string;
  blockhash: string;
  lastValidBlockHeight: number;
  circle?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    /** The error response body, for callers that need more than the message. */
    readonly data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** fetch + JSON; throws ApiError with the server's plain-English message on failure. */
export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, body === undefined ? { cache: "no-store" } : {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Couldn't reach Kolopot. Check your internet connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as (T & { ok?: boolean; message?: string }) | null;
  if (!res.ok || !data || data.ok === false) {
    throw new ApiError(data?.message ?? "Something went wrong. Please try again.", (data ?? {}) as Record<string, unknown>);
  }
  return data;
}

export const shortWallet = (w: string) => (w.length > 10 ? `${w.slice(0, 4)}…${w.slice(-4)}` : w);
