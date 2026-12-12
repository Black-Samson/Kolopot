import "server-only";
import { getChatForCircle, getCircle, getCircleProfile, getConfig, getUsernamesForWallets, isFaucetConfigured, type CircleView } from "@kolopot/core";
import { circleToken, cngnPeg, isTestToken, ngnRate } from "./circle-json";
import { log } from "./telegram";

/** Everything a page needs about a circle, read from the chain (+ names and the ₦ rate). */
export async function circlePayload(address: string) {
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
  return {
    circle: toCircleJson(circle, names),
    name: chat?.name ?? profile?.name ?? null,
    goal: profile?.goal ?? null,
    isPrivate: profile?.isPrivate ?? false,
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
