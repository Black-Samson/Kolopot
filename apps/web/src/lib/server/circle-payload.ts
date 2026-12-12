import "server-only";
import { getChatForCircle, getCircle, getCircleProfile, getConfig, getUsernamesForWallets, isFaucetConfigured, type CircleView } from "@kolopot/core";
import { circleToken, cngnPeg, isTestToken, ngnRate } from "./circle-json";
import { log } from "./telegram";

/** Everything a page needs about a circle, read from the chain (+ names and the ₦ rate). */
export async function circlePayload(address: string, viewer: string | null = null) {
  return (await circlePayloadWithLabels(address, viewer))?.payload ?? null;
}

/** Label shown instead of a wallet in a private circle. */
const memberLabel = (slot: number) => `Member ${slot + 1}`;
export const ORGANISER_LABEL = "Organiser";

/**
 * Like circlePayload, plus (server-only) the wallet → label map when names are hidden, so
 * server-rendered history can use the same labels. Private circles hide names and wallets
 * unless `viewer` (a wallet proven by a signed message) is a member or the organiser.
 */
export async function circlePayloadWithLabels(address: string, viewer: string | null = null) {
  const circle = await getCircle(address);
  if (!circle) return null;
  const token = circleToken(circle);
  const [chat, profileRow, names, rate, peg] = await Promise.all([
    getChatForCircle(address).catch((e: unknown) => (log(`chat lookup: ${String(e)}`), null)),
    getCircleProfile(address).catch((e: unknown) => (log(`profile lookup: ${String(e)}`), null)),
    getUsernamesForWallets(circle.members.map((m) => m.wallet)).catch(() => new Map<string, string>()),
    ngnRate(),
    token.kind === "cngn" ? cngnPeg() : Promise.resolve(null),
  ]);
  // A profile only counts if it names the circle's real (on-chain) admin.
  const profile = profileRow && profileRow.adminWallet === circle.admin ? profileRow : null;
  const isPrivate = profile?.isPrivate ?? false;
  const insider = viewer !== null && (viewer === circle.admin || circle.members.some((m) => m.wallet === viewer));
  const redacted = isPrivate && !insider;
  const labels = redacted ? new Map(circle.members.map((m) => [m.wallet, memberLabel(m.slot)])) : null;
  if (labels && !labels.has(circle.admin)) labels.set(circle.admin, ORGANISER_LABEL);
  const json = toCircleJson(circle, names);
  const circleJson = labels ? redact(json, labels) : json;
  const payload = {
    circle: circleJson,
    name: chat?.name ?? profile?.name ?? null,
    goal: profile?.goal ?? null,
    isPrivate,
    /** Names and wallets are hidden for this viewer. */
    redacted,
    hasChat: chat !== null,
    rate,
    testToken: isTestToken(circle),
    token,
    peg,
    // The faucet only helps if it mints this circle's token.
    faucetEnabled:
      isFaucetConfigured() &&
      (getConfig().solana.testUsdcMint?.toBase58() === circle.mint || getConfig().solana.testCngnMint?.toBase58() === circle.mint),
  };
  return { payload, labels };
}

type CircleJson = ReturnType<typeof toCircleJson>;

/** Replace every wallet with its label and drop usernames. */
function redact(c: CircleJson, labels: Map<string, string>): CircleJson {
  const l = (w: string) => labels.get(w) ?? "Member";
  return {
    ...c,
    admin: l(c.admin),
    members: c.members.map((m) => ({ ...m, wallet: l(m.wallet), username: null })),
    waitingOn: c.waitingOn.map(l),
    nextRecipient: c.nextRecipient ? l(c.nextRecipient) : null,
  };
}

function toCircleJson(c: CircleView, names: Map<string, string>) {
  return {
    address: c.address,
    admin: c.admin,
    mint: c.mint,
    status: c.status,
    contributionAmount: c.contributionAmount.toString(),
    maxMembers: c.maxMembers,
    members: c.members.map((m) => ({ ...m, username: names.get(m.wallet) ?? null })),
    seatsLeft: c.seatsLeft,
    currentRound: c.currentRound,
    totalRounds: c.totalRounds,
    waitingOn: c.waitingOn,
    roundComplete: c.roundComplete,
    nextRecipient: c.nextRecipient,
    potSize: c.potSize.toString(),
    periodSeconds: c.periodSeconds,
    roundStartedAt: c.roundStartedAt?.toISOString() ?? null,
  };
}
