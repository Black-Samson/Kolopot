// Circle reads and unsigned transaction builders. The chain is the source of truth:
// everything here is read from the program accounts, never from Supabase.
import { Program, type IdlAccounts, type Provider } from "@anchor-lang/core";
// BN comes from bn.js directly: @anchor-lang/core re-exports it, but Node ESM can't see that
// named export from its CommonJS build.
import BN from "bn.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { Connection, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { getConfig } from "./config";
import idlJson from "./idl/kolopot.json";
import type { Kolopot } from "./idl/kolopot";

export const CIRCLE_SEED = "circle";
export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 20;

type RawCircle = IdlAccounts<Kolopot>["circle"];

export type CircleStatus = "open" | "active" | "completed";

export interface CircleMember {
  wallet: string;
  /** 0-based position in the payout order (= join order). */
  slot: number;
  /** Paid in the current round. Always false when the circle isn't active. */
  paid: boolean;
  /** Already received a payout (their round has passed). */
  received: boolean;
  /** Receives the next payout. */
  isNextRecipient: boolean;
}

export interface CircleView {
  address: string;
  admin: string;
  circleId: bigint;
  mint: string;
  vault: string;
  status: CircleStatus;
  /** Per member per round, in mint base units. */
  contributionAmount: bigint;
  maxMembers: number;
  /** Members in payout order. */
  members: CircleMember[];
  /** Open seats left (only while the circle is open). */
  seatsLeft: number;
  /** 0-based round index. Equals members.length once completed. */
  currentRound: number;
  /** Total rounds = number of members once the circle is full. */
  totalRounds: number;
  /** Wallets that haven't paid this round (empty unless active). */
  waitingOn: string[];
  /** All members have paid this round, so anyone can release the pot. */
  roundComplete: boolean;
  /** Who receives the next payout, or null when open/completed. */
  nextRecipient: string | null;
  /** Full pot paid out each round: contribution × max members, in base units. */
  potSize: bigint;
  /** Contributions collected so far this round, in base units. */
  collectedThisRound: bigint;
  /** Actual vault token balance in base units (null if the vault can't be read). */
  vaultBalance: bigint | null;
  periodSeconds: number;
  /** When the current round started (null until the circle fills). */
  roundStartedAt: Date | null;
}

// ---------- program / connection ----------

let defaultConnection: Connection | undefined;

export function getConnection(): Connection {
  defaultConnection ??= new Connection(getConfig().solana.rpcUrl, "confirmed");
  return defaultConnection;
}

/** Read-only program client. Instruction building needs no wallet. */
export function getProgram(connection: Connection = getConnection()): Program<Kolopot> {
  const idl = { ...(idlJson as Kolopot), address: getConfig().solana.programId.toBase58() };
  return new Program<Kolopot>(idl, { connection } as Provider);
}

export function findCirclePda(
  admin: PublicKey,
  circleId: bigint | number,
  programId: PublicKey = getConfig().solana.programId,
): [PublicKey, number] {
  const id = Buffer.alloc(8);
  id.writeBigUInt64LE(BigInt(circleId));
  return PublicKey.findProgramAddressSync([Buffer.from(CIRCLE_SEED), admin.toBuffer(), id], programId);
}

/**
 * The mint new circles use: the devnet test-USDC mint when one is configured on devnet (so
 * people can get tokens from the faucet), otherwise NEXT_PUBLIC_USDC_MINT.
 */
export function defaultCircleMint(): PublicKey {
  const { cluster, testUsdcMint, usdcMint } = getConfig().solana;
  return cluster === "devnet" && testUsdcMint ? testUsdcMint : usdcMint;
}

export function findVault(circle: PublicKey, mint: PublicKey): PublicKey {
  return getAssociatedTokenAddressSync(mint, circle, true);
}

// ---------- reads ----------

function statusOf(raw: RawCircle["status"]): CircleStatus {
  if ("open" in raw) return "open";
  if ("active" in raw) return "active";
  return "completed";
}

/** Pure mapping from the raw account to the display-ready view (exported for tests). */
export function toCircleView(
  address: PublicKey,
  raw: RawCircle,
  vaultBalance: bigint | null,
): CircleView {
  const status = statusOf(raw.status);
  const contributionAmount = BigInt(raw.contributionAmount.toString());
  const currentRound = raw.currentRound;
  const mask = raw.paidMask;

  const members: CircleMember[] = raw.members.map((key, slot) => {
    const paid = status === "active" && (mask & (1 << slot)) !== 0;
    return {
      wallet: key.toBase58(),
      slot,
      paid,
      received: status !== "open" && slot < currentRound,
      isNextRecipient: status === "active" && slot === currentRound,
    };
  });

  const paidCount = members.filter((m) => m.paid).length;
  const waitingOn = status === "active" ? members.filter((m) => !m.paid).map((m) => m.wallet) : [];
  const mint = raw.mint;

  return {
    address: address.toBase58(),
    admin: raw.admin.toBase58(),
    circleId: BigInt(raw.circleId.toString()),
    mint: mint.toBase58(),
    vault: findVault(address, mint).toBase58(),
    status,
    contributionAmount,
    maxMembers: raw.maxMembers,
    members,
    seatsLeft: status === "open" ? raw.maxMembers - members.length : 0,
    currentRound,
    totalRounds: raw.maxMembers,
    waitingOn,
    roundComplete: status === "active" && members.length > 0 && waitingOn.length === 0,
    nextRecipient: status === "active" ? (members[currentRound]?.wallet ?? null) : null,
    potSize: contributionAmount * BigInt(raw.maxMembers),
    collectedThisRound: contributionAmount * BigInt(paidCount),
    vaultBalance,
    periodSeconds: raw.periodSeconds.toNumber(),
    roundStartedAt: status === "open" ? null : new Date(raw.roundStartTs.toNumber() * 1000),
  };
}

async function fetchRawCircle(program: Program<Kolopot>, circle: PublicKey): Promise<RawCircle> {
  const raw = await program.account.circle.fetchNullable(circle);
  if (!raw) throw new Error(`No Kolopot circle at ${circle.toBase58()}`);
  return raw;
}

/** Read a circle from the chain. Returns null if there's no circle at that address. */
export async function getCircle(
  circle: PublicKey | string,
  connection: Connection = getConnection(),
): Promise<CircleView | null> {
  const address = typeof circle === "string" ? new PublicKey(circle) : circle;
  const program = getProgram(connection);
  const raw = await program.account.circle.fetchNullable(address);
  if (!raw) return null;

  let vaultBalance: bigint | null = null;
  try {
    const bal = await connection.getTokenAccountBalance(findVault(address, raw.mint));
    vaultBalance = BigInt(bal.value.amount);
  } catch {
    vaultBalance = null; // vault closed or RPC hiccup; the circle data is still valid
  }
  return toCircleView(address, raw, vaultBalance);
}

// ---------- transaction builders ----------

export interface BuiltTx {
  /** Unsigned; fee payer = the user. Sign with the wallet, then send. */
  transaction: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
}

async function finish(
  connection: Connection,
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
): Promise<BuiltTx> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({ feePayer, blockhash, lastValidBlockHeight }).add(...instructions);
  return { transaction, blockhash, lastValidBlockHeight };
}

/** Creates `owner`'s associated token account for `mint` if it doesn't exist (no-op otherwise). */
function ensureAta(payer: PublicKey, owner: PublicKey, mint: PublicKey) {
  const ata = getAssociatedTokenAddressSync(mint, owner, true);
  return { ata, ix: createAssociatedTokenAccountIdempotentInstruction(payer, ata, owner, mint) };
}

export interface CreateCircleParams {
  admin: PublicKey;
  /** Any unused id for this admin; together with the admin it makes the circle's address. */
  circleId: bigint;
  /** Per member per round, in base units. */
  contributionAmount: bigint;
  maxMembers: number;
  periodSeconds: number;
  /** Defaults to defaultCircleMint(). */
  mint?: PublicKey;
  connection?: Connection;
}

export async function buildCreateCircleTx(p: CreateCircleParams): Promise<BuiltTx & { circle: PublicKey }> {
  if (p.contributionAmount <= 0n) throw new Error("Contribution must be more than zero");
  if (!Number.isInteger(p.maxMembers) || p.maxMembers < MIN_MEMBERS || p.maxMembers > MAX_MEMBERS) {
    throw new Error(`A circle needs ${MIN_MEMBERS} to ${MAX_MEMBERS} members`);
  }
  if (!Number.isInteger(p.periodSeconds) || p.periodSeconds <= 0) {
    throw new Error("Round length must be a positive number of seconds");
  }
  const connection = p.connection ?? getConnection();
  const program = getProgram(connection);
  const mint = p.mint ?? defaultCircleMint();
  const [circle] = findCirclePda(p.admin, p.circleId, program.programId);

  const ix = await program.methods
    .createCircle(
      new BN(p.circleId.toString()),
      new BN(p.contributionAmount.toString()),
      p.maxMembers,
      new BN(p.periodSeconds),
    )
    .accountsPartial({
      admin: p.admin,
      circle,
      mint,
      vault: findVault(circle, mint),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();

  return { ...(await finish(connection, p.admin, [ix])), circle };
}

export interface MemberTxParams {
  circle: PublicKey;
  member: PublicKey;
  connection?: Connection;
}

/** Join a circle. Also creates the member's USDC account if missing, so they can pay and be paid. */
export async function buildJoinTx(p: MemberTxParams): Promise<BuiltTx> {
  const connection = p.connection ?? getConnection();
  const program = getProgram(connection);
  const raw = await fetchRawCircle(program, p.circle);
  const { ix: ataIx } = ensureAta(p.member, p.member, raw.mint);

  const ix = await program.methods
    .joinCircle()
    .accountsPartial({ member: p.member, circle: p.circle })
    .instruction();

  return finish(connection, p.member, [ataIx, ix]);
}

export interface ContributeTxParams extends MemberTxParams {
  /**
   * Solana Pay reference: an extra read-only key added to the contribute instruction so the
   * payment can be found later with getSignaturesForAddress(reference). The program ignores it.
   */
  reference?: PublicKey;
}

/** Pay this round's contribution from the member's USDC account. */
export async function buildContributeTx(p: ContributeTxParams): Promise<BuiltTx> {
  const connection = p.connection ?? getConnection();
  const program = getProgram(connection);
  const raw = await fetchRawCircle(program, p.circle);
  const { ata, ix: ataIx } = ensureAta(p.member, p.member, raw.mint);

  const ix = await program.methods
    .contribute()
    .accountsPartial({
      member: p.member,
      circle: p.circle,
      mint: raw.mint,
      memberTokenAccount: ata,
      vault: findVault(p.circle, raw.mint),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  if (p.reference) ix.keys.push({ pubkey: p.reference, isSigner: false, isWritable: false });

  return finish(connection, p.member, [ataIx, ix]);
}

export interface PayoutTxParams {
  circle: PublicKey;
  /** Whoever releases the pot (anyone). Pays the fee, and the rent if the recipient's account is missing. */
  payer: PublicKey;
  connection?: Connection;
}

/** Release the pot to this round's recipient. Permissionless. */
export async function buildPayoutTx(p: PayoutTxParams): Promise<BuiltTx & { recipient: PublicKey }> {
  const connection = p.connection ?? getConnection();
  const program = getProgram(connection);
  const raw = await fetchRawCircle(program, p.circle);
  const recipient = raw.members[raw.currentRound];
  if (!recipient) throw new Error("This circle has no payout due");
  const { ata, ix: ataIx } = ensureAta(p.payer, recipient, raw.mint);

  const ix = await program.methods
    .payout()
    .accountsPartial({
      circle: p.circle,
      mint: raw.mint,
      vault: findVault(p.circle, raw.mint),
      recipientTokenAccount: ata,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();

  return { ...(await finish(connection, p.payer, [ataIx, ix])), recipient };
}

// ---------- links ----------

/** Solana Explorer link for a transaction, on the configured cluster (devnet unless set otherwise). */
export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}${explorerSuffix()}`;
}

/** Solana Explorer link for an account (e.g. the circle itself), on the configured cluster. */
export function explorerAccountUrl(address: string): string {
  return `https://explorer.solana.com/address/${encodeURIComponent(address)}${explorerSuffix()}`;
}

function explorerSuffix(): string {
  const cluster = getConfig().solana.cluster ?? "devnet";
  return cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
}
