// Server-only configuration for @kolopot/core, validated with Zod.
// Never import this from browser code: it reads secrets (CoinGecko key, Supabase service key).
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";

/**
 * Values copied from .env.example that were never filled in ("your_…", "REPLACE_…",
 * "generate_…", "your-project") count as unset, so an unconfigured optional service
 * (e.g. Supabase) is skipped instead of being called with a fake URL.
 */
const PLACEHOLDER = /^(your[_-]|replace[_-]|generate[_-])|your-project/i;

const optional = (schema: z.ZodType<string>) =>
  z.preprocess(
    (v) => (typeof v === "string" && (v.trim() === "" || PLACEHOLDER.test(v)) ? undefined : v),
    schema.optional(),
  );

const publicKey = z.string().refine(
  (v) => {
    try {
      new PublicKey(v);
      return true;
    } catch {
      return false;
    }
  },
  { message: "must be a base58 Solana public key" },
);

const EnvSchema = z.object({
  SOLANA_RPC_URL: z.url().default("https://api.devnet.solana.com"),
  NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: publicKey,
  NEXT_PUBLIC_USDC_MINT: publicKey,

  COINGECKO_BASE_URL: z.url().default("https://pro-api.coingecko.com/api/v3"),
  COINGECKO_API_KEY_HEADER: z.string().min(1).default("x-cg-pro-api-key"),
  // Optional so the public endpoint can be used in dev (set COINGECKO_BASE_URL to
  // https://api.coingecko.com/api/v3 and leave the key empty).
  COINGECKO_API_KEY: optional(z.string().min(1)),

  SUPABASE_URL: optional(z.url()),
  SUPABASE_SERVICE_ROLE_KEY: optional(z.string().min(1)),
});

export interface CoreConfig {
  solana: {
    rpcUrl: string;
    programId: PublicKey;
    usdcMint: PublicKey;
  };
  coingecko: {
    baseUrl: string;
    apiKeyHeader: string;
    /** Never log or return this. */
    apiKey: string | undefined;
  };
  /** null when Supabase isn't configured (rates then cache in memory only). */
  supabase: { url: string; serviceRoleKey: string } | null;
}

/** Parse and validate an env object. Error messages name the variable but never echo its value. */
export function parseConfig(env: Record<string, string | undefined>): CoreConfig {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid Kolopot server config: ${problems}`);
  }
  const e = result.data;
  return {
    solana: {
      rpcUrl: e.SOLANA_RPC_URL,
      programId: new PublicKey(e.NEXT_PUBLIC_KOLOPOT_PROGRAM_ID),
      usdcMint: new PublicKey(e.NEXT_PUBLIC_USDC_MINT),
    },
    coingecko: {
      baseUrl: e.COINGECKO_BASE_URL.replace(/\/+$/, ""),
      apiKeyHeader: e.COINGECKO_API_KEY_HEADER,
      apiKey: e.COINGECKO_API_KEY,
    },
    supabase:
      e.SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY
        ? { url: e.SUPABASE_URL, serviceRoleKey: e.SUPABASE_SERVICE_ROLE_KEY }
        : null,
  };
}

let cached: CoreConfig | undefined;

/** Config from process.env, parsed once. */
export function getConfig(): CoreConfig {
  cached ??= parseConfig(process.env);
  return cached;
}

/** For tests only. */
export function resetConfigForTests(): void {
  cached = undefined;
}
