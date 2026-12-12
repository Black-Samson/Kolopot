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
import { createHmac, createPublicKey, verify as cryptoVerify } from "node:crypto";
import { getSupabase } from "./cache";
import { getConnection } from "./circles";
import { getConfig } from "./config";
import { isWalletLinked } from "./linking";

export const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
/** Mainnet USDC. Refused outright, whatever else is configured. */
export const MAINNET_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const FAUCET_AMOUNT = 100_000_000n; // 100 test USDC (6 decimals)
/** ₦150,000 of devnet test cNGN (6 decimals), sent with the test USDC when cNGN is set up. */
export const FAUCET_CNGN_AMOUNT = 150_000_000_000n;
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
  | { ok: true; signature: string; amount: bigint; mint: string; solTopUpLamports: number; cngnAmount: bigint }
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
    // Test cNGN too, if this deployment has it and the faucet key controls it.
    let cngnAmount = 0n;
    const cngn = config.solana.testCngnMint;
    if (cngn) {
      const info = await getMint(connection, cngn).catch(() => null);
      if (info?.mintAuthority?.equals(authority.publicKey) && info.decimals === 6) {
        const cngnAta = getAssociatedTokenAddressSync(cngn, owner, true);
        tx.add(
          createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, cngnAta, owner, cngn),
          createMintToInstruction(cngn, cngnAta, authority.publicKey, FAUCET_CNGN_AMOUNT),
        );
        cngnAmount = FAUCET_CNGN_AMOUNT;
      } else {
        log("faucet: test cNGN skipped (faucet key isn't its mint authority, or it doesn't have 6 decimals)");
      }
    }
    const solTopUpLamports = (await connection.getBalance(owner)) < SOL_TOP_UP_BELOW ? SOL_TOP_UP : 0;
    if (solTopUpLamports) {
      tx.add(SystemProgram.transfer({ fromPubkey: authority.publicKey, toPubkey: owner, lamports: solTopUpLamports }));
    }
    const signature = await sendAndConfirmTransaction(connection, tx, [authority], { commitment: "confirmed" });
    return { ok: true, signature, amount: FAUCET_AMOUNT, mint: mint.toBase58(), solTopUpLamports, cngnAmount };
  } catch (e) {
    // Minting failed: give the claim back so they can retry.
    await claims.release(wallet).catch(() => undefined);
    throw e;
  }
}

// ---------- web faucet for wallets not linked to Telegram ----------
//
// The website can't rely on a Telegram link, so a wallet proves it's yours by signing a short
// message, and each IP address (stored only as a salted hash) gets FAUCET_CLAIMS_PER_IP claims
// per cooldown on top of the per-wallet limit (a few, so a family or a demo with 3 phones on
// one Wi-Fi still works). Without the IP limit anyone could make throwaway wallets and
// drain the faucet's devnet SOL.

export const FAUCET_PROOF_MAX_AGE_MS = 5 * 60 * 1000;
export const FAUCET_CLAIMS_PER_IP = 5;

/** The exact text the wallet signs. */
export function faucetProofMessage(wallet: string, issuedAt: string): string {
  return `Kolopot devnet faucet\nWallet: ${wallet}\nTime: ${issuedAt}\nThis only proves the wallet is yours. It costs nothing.`;
}

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Did `wallet` sign exactly `message` (wallet signMessage: raw ed25519 over UTF-8)? */
export function verifyWalletMessage(wallet: string, message: string, signatureB64: string): boolean {
  try {
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, new PublicKey(wallet).toBuffer()]),
      format: "der",
      type: "spki",
    });
    const sig = Buffer.from(signatureB64, "base64");
    if (sig.length !== 64) return false;
    return cryptoVerify(null, Buffer.from(message), key, sig);
  } catch {
    return false;
  }
}

/** Is `issuedAt` within `maxAgeMs` of now (either side, for small clock differences)? */
export function isFreshIssuedAt(issuedAt: string, maxAgeMs: number, now: Date = new Date()): boolean {
  const t = Date.parse(issuedAt);
  return !Number.isNaN(t) && Math.abs(now.getTime() - t) <= maxAgeMs;
}

/** Check a signed faucet message: right wallet, recent, valid ed25519 signature. */
export function verifyFaucetProof(
  wallet: string,
  proof: { issuedAt: string; signature: string },
  now: Date = new Date(),
): boolean {
  if (!isFreshIssuedAt(proof.issuedAt, FAUCET_PROOF_MAX_AGE_MS, now)) return false;
  return verifyWalletMessage(wallet, faucetProofMessage(wallet, proof.issuedAt), proof.signature);
}

export interface FaucetIpStore {
  claim(ipHash: string, cooldownSeconds: number): Promise<boolean>;
  release(ipHash: string): Promise<void>;
}

export function createMemoryFaucetIpStore(now: () => Date = () => new Date()): FaucetIpStore {
  const claims = new Map<string, Date>();
  return {
    async claim(ip, cooldownSeconds) {
      const last = claims.get(ip);
      if (last && now().getTime() - last.getTime() < cooldownSeconds * 1000) return false;
      claims.set(ip, now());
      return true;
    },
    async release(ip) {
      claims.delete(ip);
    },
  };
}

export function createSupabaseFaucetIpStore(db: SupabaseClient): FaucetIpStore {
  return {
    async claim(ipHash, cooldownSeconds) {
      const { data, error } = await db.rpc("kolopot_claim_faucet_ip", { p_ip_hash: ipHash, p_cooldown_seconds: cooldownSeconds });
      if (error) throw new Error(`kolopot_claim_faucet_ip failed: ${error.message}`);
      return data === true;
    },
    async release(ipHash) {
      const { error } = await db.from("faucet_ip_claims").delete().eq("ip_hash", ipHash);
      if (error) throw new Error(`faucet_ip_claims delete failed: ${error.message}`);
    },
  };
}

/** Salted hash of an IP address; the salt comes from a server secret, so hashes can't be reversed by lookup. */
export function hashIp(ip: string, salt: string): string {
  return createHmac("sha256", salt).update(`kolopot:faucet-ip:v1:${ip}`).digest("base64url");
}

export type WebFaucetResult = FaucetResult | { ok: false; reason: "needs_proof" | "bad_proof" | "ip_cooldown"; message: string };

/**
 * Website faucet. Telegram-linked wallets: same as /faucet. Other wallets: need a signed
 * proof, and the IP gets one claim per cooldown too. Same 24 h per-wallet limit either way.
 */
export async function requestTestUsdcWeb(
  input: { wallet: string; ip: string; proof?: { issuedAt: string; signature: string } },
  deps: FaucetDeps & { ipClaims?: FaucetIpStore; ipSalt?: string } = {},
): Promise<WebFaucetResult> {
  const linked = await (deps.isLinked ?? isWalletLinked)(input.wallet).catch(() => false);
  if (linked) return requestTestUsdc(input.wallet, deps);
  if (!input.proof) return { ok: false, reason: "needs_proof", message: "Approve the sign-in message in your wallet to get test tokens." };
  if (!verifyFaucetProof(input.wallet, input.proof)) {
    return { ok: false, reason: "bad_proof", message: "We couldn't check that signature. Please try again." };
  }
  const salt = deps.ipSalt ?? getConfig().supabase?.serviceRoleKey;
  if (!salt) return fail("disabled");
  const ipClaims =
    deps.ipClaims ??
    (() => {
      const db = getSupabase();
      if (!db) throw new Error("The faucet needs Supabase.");
      return createSupabaseFaucetIpStore(db);
    })();
  // One row per (IP, slot): the IP is allowed FAUCET_CLAIMS_PER_IP claims per cooldown.
  let ipHash: string | null = null;
  for (let slot = 0; slot < FAUCET_CLAIMS_PER_IP && !ipHash; slot++) {
    const h = hashIp(`${input.ip}#${slot}`, salt);
    if (await ipClaims.claim(h, FAUCET_COOLDOWN_SECONDS)) ipHash = h;
  }
  if (!ipHash) {
    return {
      ok: false,
      reason: "ip_cooldown",
      message: "This network has had its test tokens for today. Link your wallet in Telegram for your own daily limit, or try again tomorrow.",
    };
  }
  const claimed = ipHash;
  const r = await requestTestUsdc(input.wallet, { ...deps, isLinked: async () => true }).catch(async (e: unknown) => {
    await ipClaims.release(claimed).catch(() => undefined);
    throw e;
  });
  if (!r.ok) await ipClaims.release(claimed).catch(() => undefined);
  return r;
}
