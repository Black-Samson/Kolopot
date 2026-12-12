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

/**
 * Supabase server key: the new secret key ("sb_secret_…", Dashboard → Project Settings →
 * API Keys) or the legacy service_role JWT ("eyJ…"). A publishable / anon key is refused:
 * with RLS on and no policies it can read nothing, so using it would only fail later and
 * more confusingly.
 */
const supabaseServerKey = z
  .string()
  .min(1)
  .refine((v) => !v.startsWith("sb_publishable_"), {
    message: "is a publishable key; use the secret key (sb_secret_…) instead",
  })
  .refine((v) => v.startsWith("sb_secret_") || /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(v), {
    message: "must be a Supabase secret key (sb_secret_…) or a legacy service_role key (eyJ…)",
  });

const EnvSchema = z.object({
  SOLANA_RPC_URL: z.url().default("https://api.devnet.solana.com"),
  NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: publicKey,
  NEXT_PUBLIC_USDC_MINT: publicKey,
  // "devnet" | "testnet" | "mainnet-beta". The faucet only runs when this is "devnet" AND the
  // RPC's genesis hash is devnet's.
  NEXT_PUBLIC_SOLANA_CLUSTER: optional(z.enum(["devnet", "testnet", "mainnet-beta"])),
  // Devnet test-USDC mint (6 decimals) that the faucet mints from. New circles use it when set.
  NEXT_PUBLIC_TEST_USDC_MINT: optional(publicKey),
  // Devnet "test cNGN" mint (6 decimals, same faucet key as its authority). Optional: when
  // set, the website offers "Save in naira (cNGN)". On mainnet this would be the real cNGN.
  NEXT_PUBLIC_TEST_CNGN_MINT: optional(publicKey),
  // Secret key of the test mint's mint authority (base58, or a JSON byte array). Server only.
  FAUCET_SECRET_KEY: optional(z.string().min(32)),

  COINGECKO_BASE_URL: z.url().default("https://pro-api.coingecko.com/api/v3"),
  COINGECKO_API_KEY_HEADER: z.string().min(1).default("x-cg-pro-api-key"),
  // Optional so the public endpoint can be used in dev (set COINGECKO_BASE_URL to
  // https://api.coingecko.com/api/v3 and leave the key empty).
  COINGECKO_API_KEY: optional(z.string().min(1)),

  SUPABASE_URL: optional(z.url()),
  // SUPABASE_SECRET_KEY is accepted as another name for the same thing (the dashboard now
  // calls it "secret key"); SUPABASE_SERVICE_ROLE_KEY wins if both are set.
  SUPABASE_SERVICE_ROLE_KEY: optional(supabaseServerKey),
  SUPABASE_SECRET_KEY: optional(supabaseServerKey),
});

export interface CoreConfig {
  solana: {
    rpcUrl: string;
    programId: PublicKey;
    usdcMint: PublicKey;
    /** As configured; null if unset. Never trust it alone for safety checks (see faucet.ts). */
    cluster: "devnet" | "testnet" | "mainnet-beta" | null;
    /** Devnet test-USDC mint, or null. */
    testUsdcMint: PublicKey | null;
    /** Devnet test-cNGN mint, or null (then naira circles aren't offered). */
    testCngnMint: PublicKey | null;
  };
  /** Devnet faucet signer. null unless FAUCET_SECRET_KEY is set. Never log it. */
  faucet: { secretKey: string } | null;
  coingecko: {
    baseUrl: string;
    apiKeyHeader: string;
    /** Never log or return this. */
    apiKey: string | undefined;
  };
  /**
   * null when Supabase isn't configured (rates then cache in memory only).
   * `serviceRoleKey` is the server key in either format (sb_secret_… or legacy JWT). Never log it.
   */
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
      // Validated by the enum above; optional() only widens the inferred type.
      cluster: (e.NEXT_PUBLIC_SOLANA_CLUSTER as CoreConfig["solana"]["cluster"] | undefined) ?? null,
      testUsdcMint: e.NEXT_PUBLIC_TEST_USDC_MINT ? new PublicKey(e.NEXT_PUBLIC_TEST_USDC_MINT) : null,
      testCngnMint: e.NEXT_PUBLIC_TEST_CNGN_MINT ? new PublicKey(e.NEXT_PUBLIC_TEST_CNGN_MINT) : null,
    },
    faucet: e.FAUCET_SECRET_KEY ? { secretKey: e.FAUCET_SECRET_KEY } : null,
    coingecko: {
      baseUrl: e.COINGECKO_BASE_URL.replace(/\/+$/, ""),
      apiKeyHeader: e.COINGECKO_API_KEY_HEADER,
      apiKey: e.COINGECKO_API_KEY,
    },
    supabase: supabaseConfig(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY ?? e.SUPABASE_SECRET_KEY),
  };
}

function supabaseConfig(url: string | undefined, key: string | undefined): CoreConfig["supabase"] {
  return url && key ? { url: url.replace(/\/+$/, ""), serviceRoleKey: key } : null;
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
