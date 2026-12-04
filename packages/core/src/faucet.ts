// Devnet-only faucet: mints 100 test USDC (our own devnet test mint) to a linked wallet, at
// most once per wallet per 24 hours, and tops up a little devnet SOL for fees if the wallet
// is nearly empty.
//
// It can never run on mainnet. Every request checks, in this order:
//   1. NEXT_PUBLIC_SOLANA_CLUSTER is "devnet";
//   2. the RPC's genesis hash is devnet's (so a mainnet RPC URL is refused even if the
//      cluster variable is wrong);
//   3. the mint's on-chain mint authority is the faucet key (so it can only mint our own test
//      mint, never real USDC, whose authority we don't hold).
// The faucet key only controls a worthless devnet test mint and a little devnet SOL.
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
  type Connection,
} from "@solana/web3.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import bs58 from "bs58";
import { getSupabase } from "./cache";
import { getConnection } from "./circles";
import { getConfig } from "./config";
import { isWalletLinked } from "./linking";

export const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
/** Mainnet USDC. Refused outright, whatever else is configured. */
export const MAINNET_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const FAUCET_AMOUNT = 100_000_000n; // 100 test USDC (6 decimals)
export const FAUCET_COOLDOWN_SECONDS = 24 * 60 * 60;
/** Wallets with less SOL than this also get SOL_TOP_UP, so they can pay fees. */
export const SOL_TOP_UP_BELOW = 0.02 * LAMPORTS_PER_SOL;
export const SOL_TOP_UP = 0.05 * LAMPORTS_PER_SOL;
/** Below this the faucet itself is out of SOL. */
const FAUCET_MIN_LAMPORTS = 0.01 * LAMPORTS_PER_SOL;

// ---------- claims storage ----------

export interface FaucetClaimStore {
  /** Record a claim now unless the wallet claimed within the cooldown. Atomic. */
  claim(wallet: string, cooldownSeconds: number): Promise<boolean>;
  /** Undo a claim (minting failed). */
  release(wallet: string): Promise<void>;
  lastClaim(wallet: string): Promise<Date | null>;
}

export function createMemoryFaucetClaimStore(now: () => Date = () => new Date()): FaucetClaimStore {
  const claims = new Map<string, Date>();
  return {
    async claim(wallet, cooldownSeconds) {
      const last = claims.get(wallet);
      if (last && now().getTime() - last.getTime() < cooldownSeconds * 1000) return false;
      claims.set(wallet, now());
      return true;
    },
    async release(wallet) {
      claims.delete(wallet);
    },
    async lastClaim(wallet) {
      return claims.get(wallet) ?? null;
    },
  };
}

export function createSupabaseFaucetClaimStore(db: SupabaseClient): FaucetClaimStore {
  return {
    async claim(wallet, cooldownSeconds) {
      const { data, error } = await db.rpc("kolopot_claim_faucet", { p_wallet: wallet, p_cooldown_seconds: cooldownSeconds });
      if (error) throw new Error(`kolopot_claim_faucet failed: ${error.message}`);
      return data === true;
    },
    async release(wallet) {
      const { error } = await db.from("faucet_claims").delete().eq("wallet", wallet);
      if (error) throw new Error(`faucet_claims delete failed: ${error.message}`);
    },
    async lastClaim(wallet) {
      const { data, error } = await db.from("faucet_claims").select("claimed_at").eq("wallet", wallet).maybeSingle();
      if (error) throw new Error(`faucet_claims read failed: ${error.message}`);
      return data ? new Date(data.claimed_at as string) : null;
    },
  };
}

// ---------- key + safety checks ----------

/** Parse the faucet secret key: base58 (as Phantom exports) or a JSON byte array (as solana-keygen writes). */
export function parseSecretKey(raw: string): Keypair {
  const text = raw.trim();
  const bytes = text.startsWith("[") ? Uint8Array.from(JSON.parse(text) as number[]) : bs58.decode(text);
  if (bytes.length !== 64) throw new Error("FAUCET_SECRET_KEY must be a 64-byte secret key");
  return Keypair.fromSecretKey(bytes);
}

const genesisChecked = new WeakMap<Connection, Promise<string>>();

/** Throws unless the cluster setting AND the RPC's genesis hash both say devnet. */
export async function assertDevnet(connection: Connection): Promise<void> {
  if (getConfig().solana.cluster !== "devnet") throw new FaucetDisabled("NEXT_PUBLIC_SOLANA_CLUSTER is not devnet");
  let hash = genesisChecked.get(connection);
  if (!hash) {
    hash = connection.getGenesisHash();
    genesisChecked.set(connection, hash);
    hash.catch(() => genesisChecked.delete(connection));
  }
  if ((await hash) !== DEVNET_GENESIS_HASH) throw new FaucetDisabled("the RPC is not a devnet RPC");
}

class FaucetDisabled extends Error {}

// ---------- API ----------

export type FaucetFailure = "disabled" | "invalid_wallet" | "not_linked" | "cooldown" | "faucet_empty";

export type FaucetResult =
  | { ok: true; signature: string; amount: bigint; mint: string; solTopUpLamports: number }
  | { ok: false; reason: FaucetFailure; message: string; nextClaimAt?: Date };

export interface FaucetDeps {
  connection?: Connection;
  claims?: FaucetClaimStore;
  isLinked?: (wallet: string) => Promise<boolean>;
  log?: (msg: string) => void;
}

const MESSAGES: Record<FaucetFailure, string> = {
  disabled: "Test USDC is only available on devnet, and the faucet isn't set up here.",
  invalid_wallet: "That doesn't look like a Solana wallet address.",
  not_linked: "Link your wallet in Telegram first (send /start to the bot), then try again.",
  cooldown: "This wallet already got test USDC in the last 24 hours.",
  faucet_empty: "The test faucet has run out of devnet SOL. Please tell the Kolopot team.",
};

const fail = (reason: FaucetFailure, extra: { nextClaimAt?: Date } = {}): FaucetResult => ({
  ok: false,
  reason,
  message: MESSAGES[reason],
  ...extra,
});

function defaultClaims(): FaucetClaimStore {
  const db = getSupabase();
  if (!db) throw new Error("The faucet needs Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  return createSupabaseFaucetClaimStore(db);
}

/** Quick check for the UI: is the faucet configured for this deployment? (No RPC calls.) */
export function isFaucetConfigured(): boolean {
  const c = getConfig();
  return c.solana.cluster === "devnet" && c.faucet !== null && c.solana.testUsdcMint !== null;
}

/**
 * Mint FAUCET_AMOUNT test USDC to `wallet` (and a little SOL if it's nearly empty).
 * Never throws for user-facing problems: returns { ok: false, message }. Throws on RPC or
 * database failures.
 */
export async function requestTestUsdc(wallet: string, deps: FaucetDeps = {}): Promise<FaucetResult> {
  const log = deps.log ?? console.error;
  let owner: PublicKey;
  try {
    owner = new PublicKey(wallet);
    if (owner.toBase58() !== wallet) return fail("invalid_wallet");
  } catch {
    return fail("invalid_wallet");
  }

  const config = getConfig();
  const mint = config.solana.testUsdcMint;
  if (!isFaucetConfigured() || !mint || !config.faucet) return fail("disabled");
  if (mint.toBase58() === MAINNET_USDC_MINT) return fail("disabled");

  const connection = deps.connection ?? getConnection();
  try {
    await assertDevnet(connection);
  } catch (e) {
    if (e instanceof FaucetDisabled) {
      log(`faucet disabled: ${e.message}`);
      return fail("disabled");
    }
    throw e;
  }

  const authority = parseSecretKey(config.faucet.secretKey);
  const mintInfo = await getMint(connection, mint);
  if (!mintInfo.mintAuthority?.equals(authority.publicKey) || mintInfo.decimals !== 6) {
    log("faucet disabled: the faucet key is not the test mint's authority, or the mint doesn't have 6 decimals");
    return fail("disabled");
  }

  if (!(await (deps.isLinked ?? isWalletLinked)(wallet))) return fail("not_linked");
  if ((await connection.getBalance(authority.publicKey)) < FAUCET_MIN_LAMPORTS) return fail("faucet_empty");

  const claims = deps.claims ?? defaultClaims();
  if (!(await claims.claim(wallet, FAUCET_COOLDOWN_SECONDS))) {
    const last = await claims.lastClaim(wallet);
    return fail("cooldown", last ? { nextClaimAt: new Date(last.getTime() + FAUCET_COOLDOWN_SECONDS * 1000) } : {});
  }

  try {
    const ata = getAssociatedTokenAddressSync(mint, owner, true);
    const tx = new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, ata, owner, mint),
      createMintToInstruction(mint, ata, authority.publicKey, FAUCET_AMOUNT),
    );
    const solTopUpLamports = (await connection.getBalance(owner)) < SOL_TOP_UP_BELOW ? SOL_TOP_UP : 0;
    if (solTopUpLamports) {
      tx.add(SystemProgram.transfer({ fromPubkey: authority.publicKey, toPubkey: owner, lamports: solTopUpLamports }));
    }
    const signature = await sendAndConfirmTransaction(connection, tx, [authority], { commitment: "confirmed" });
    return { ok: true, signature, amount: FAUCET_AMOUNT, mint: mint.toBase58(), solTopUpLamports };
  } catch (e) {
    // Minting failed: give the claim back so they can retry.
    await claims.release(wallet).catch(() => undefined);
    throw e;
  }
}
