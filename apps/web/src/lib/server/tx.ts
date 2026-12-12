import "server-only";
import { randomBytes } from "node:crypto";
import {
  buildContributeTx,
  buildCreateCircleTx,
  buildJoinTx,
  buildPayoutTx,
  defaultCircleMint,
  formatTokenAmount,
  getCircle,
  getConnection,
  isFaucetConfigured,
  tokenForMint,
  type BuiltTx,
  type CircleView,
} from "@kolopot/core";
import { validateCircleSettings, verifyCreateLink, type CircleSettings } from "@kolopot/bot";
import { z } from "zod";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

// Builds unsigned transactions for the pages and for Solana Pay, after checking the circle's
// state on-chain so people get a plain-English reason instead of a failed wallet simulation.

export class TxRefused extends Error {
  constructor(
    message: string,
    readonly reason: string,
  ) {
    super(message);
  }
}

export interface TxJson {
  transaction: string;
  blockhash: string;
  lastValidBlockHeight: number;
  circle?: string;
}

export function toJson(b: BuiltTx, extra: { circle?: string } = {}): TxJson {
  return {
    transaction: b.transaction.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
    blockhash: b.blockhash,
    lastValidBlockHeight: b.lastValidBlockHeight,
    ...extra,
  };
}

export function parseKey(v: string, what = "address"): PublicKey {
  try {
    const k = new PublicKey(v);
    if (k.toBase58() === v) return k;
  } catch {
    // fall through
  }
  throw new TxRefused(`That ${what} isn't valid.`, "invalid_input");
}

const MIN_FEE_LAMPORTS = 0.003 * LAMPORTS_PER_SOL;
const faucetHint = () => (isFaucetConfigured() ? " Tap “Get test money” to get some." : "");

export async function needSol(account: PublicKey, lamports = MIN_FEE_LAMPORTS) {
  if ((await getConnection().getBalance(account)) < lamports) {
    throw new TxRefused(
      `Your wallet needs a little SOL for the network fee (about ${(lamports / LAMPORTS_PER_SOL).toFixed(3)} SOL).` +
        (isFaucetConfigured() ? " Tap “Get test money”: it also sends some devnet SOL to empty wallets." : ""),
      "low_sol",
    );
  }
}

async function loadCircle(address: PublicKey): Promise<CircleView> {
  const c = await getCircle(address);
  if (!c) throw new TxRefused("We couldn't find this circle.", "not_found");
  return c;
}

/** Settings as the create form sends them (amount in base units, as a string). */
export const SettingsJson = z.object({
  name: z.string().max(64),
  amount: z.string().regex(/^\d{1,19}$/),
  members: z.number().int(),
  periodSeconds: z.number().int(),
});

/**
 * The circle settings for a create link: fixed in the link (typed /newcircle), or chosen on
 * the form (`/newcircle` alone) and validated with the same rules.
 */
export function settingsFor(
  linkQuery: string,
  botToken: string,
  form: z.infer<typeof SettingsJson> | undefined,
  now?: Date,
): { link: { chatId: number; createdBy: number; wallet: string }; settings: CircleSettings } {
  const v = verifyCreateLink(new URLSearchParams(linkQuery), botToken, now);
  if (!v.ok) {
    throw new TxRefused(
      v.reason === "expired"
        ? "This link has expired (they last 24 hours). Send /newcircle in your group again."
        : "This link isn't valid. Send /newcircle in your group again.",
      `link_${v.reason}`,
    );
  }
  if (v.preset) return { link: v.value, settings: v.preset };
  if (!form) throw new TxRefused("Fill in the circle's details first.", "missing_settings");
  const settings: CircleSettings = { ...form, name: form.name.trim(), amount: BigInt(form.amount) };
  const problem = validateCircleSettings(settings);
  if (problem) throw new TxRefused(problem, "invalid_settings");
  return { link: v.value, settings };
}

/** create_circle, only from a valid signed /newcircle link and only for the wallet it names. */
export async function buildCreate(
  account: PublicKey,
  linkQuery: string,
  botToken: string,
  form?: z.infer<typeof SettingsJson>,
): Promise<TxJson> {
  const { link, settings } = settingsFor(linkQuery, botToken, form);
  if (account.toBase58() !== link.wallet) {
    throw new TxRefused("Connect the wallet you linked in Telegram: only it can create this circle.", "wrong_wallet");
  }
  // Circle account rent (~0.0023 SOL, sized for 20 seats) + vault account (~0.0008) + fee.
  await needSol(account, 0.004 * LAMPORTS_PER_SOL);
  // Any unused id works; random 63-bit keeps it simple and collision-free in practice.
  const circleId = randomBytes(8).readBigUInt64LE() & 0x7fff_ffff_ffff_ffffn;
  const built = await buildCreateCircleTx({
    admin: account,
    circleId,
    contributionAmount: settings.amount,
    maxMembers: settings.members,
    periodSeconds: settings.periodSeconds,
    mint: defaultCircleMint(),
  });
  return toJson(built, { circle: built.circle.toBase58() });
}

export async function buildJoin(account: PublicKey, circle: PublicKey): Promise<TxJson> {
  const c = await loadCircle(circle);
  if (c.members.some((m) => m.wallet === account.toBase58())) throw new TxRefused("You're already in this circle.", "already_member");
  if (c.status !== "open") {
    throw new TxRefused(c.status === "completed" ? "This circle has finished." : "This circle is full and has started.", "not_open");
  }
  await needSol(account);
  return toJson(await buildJoinTx({ circle, member: account }));
}

export async function buildContribute(account: PublicKey, circle: PublicKey, reference?: PublicKey): Promise<TxJson> {
  const c = await loadCircle(circle);
  const me = c.members.find((m) => m.wallet === account.toBase58());
  if (!me) throw new TxRefused("This wallet isn't a member of the circle. Connect the wallet you joined with.", "not_member");
  if (c.status !== "active") {
    throw new TxRefused(
      c.status === "open" ? "The circle hasn't started yet: payments start once every seat is taken." : "This circle has finished.",
      "not_active",
    );
  }
  if (me.paid) throw new TxRefused("You've already paid this round. ✅", "already_paid");

  const kind = tokenForMint(c.mint)?.kind ?? "usdc";
  const ata = getAssociatedTokenAddressSync(new PublicKey(c.mint), account, true);
  const balance = await getConnection()
    .getTokenAccountBalance(ata)
    .then((b) => BigInt(b.value.amount))
    .catch(() => 0n);
  if (balance < c.contributionAmount) {
    throw new TxRefused(
      `You need ${formatTokenAmount(c.contributionAmount, kind)} in this wallet and have ${formatTokenAmount(balance, kind)}.${faucetHint()}`,
      "low_balance",
    );
  }
  await needSol(account);
  return toJson(await buildContributeTx({ circle, member: account, reference }));
}

export async function buildPayout(account: PublicKey, circle: PublicKey): Promise<TxJson> {
  const c = await loadCircle(circle);
  if (c.status !== "active") throw new TxRefused("There's no pot to release right now.", "not_active");
  if (!c.roundComplete) throw new TxRefused("Not everyone has paid yet, so the pot can't be released.", "round_not_complete");
  // May also create the recipient's USDC account (~0.002 SOL rent).
  await needSol(account, 0.005 * LAMPORTS_PER_SOL);
  return toJson(await buildPayoutTx({ circle, payer: account }));
}
