import type { CircleView } from "@kolopot/core";

export const W = {
  ada: "AdaW1111111111111111111111111111111111111111",
  bayo: "BayoW111111111111111111111111111111111111111",
  chi: "ChiW11111111111111111111111111111111111111111",
};
export const CIRCLE = "G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt";
export const USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const TEN_USDC = 10_000_000n;

/** A 3-member weekly circle of 10 USDC, active in round 2 (index 1): Ada and Bayo paid, Chi hasn't. */
export function activeCircle(overrides: Partial<CircleView> = {}): CircleView {
  return {
    address: CIRCLE,
    admin: W.ada,
    circleId: 1n,
    mint: USDC,
    vault: "Vault111111111111111111111111111111111111111",
    status: "active",
    contributionAmount: TEN_USDC,
    maxMembers: 3,
    members: [
      { wallet: W.ada, slot: 0, paid: true, received: true, isNextRecipient: false },
      { wallet: W.bayo, slot: 1, paid: true, received: false, isNextRecipient: true },
      { wallet: W.chi, slot: 2, paid: false, received: false, isNextRecipient: false },
    ],
    seatsLeft: 0,
    currentRound: 1,
    totalRounds: 3,
    waitingOn: [W.chi],
    roundComplete: false,
    nextRecipient: W.bayo,
    potSize: 30_000_000n,
    collectedThisRound: 20_000_000n,
    vaultBalance: 20_000_000n,
    periodSeconds: 7 * 24 * 3600,
    roundStartedAt: new Date("2026-12-01T10:00:00Z"),
    ...overrides,
  };
}

export const RATE = { ngnPerUsdc: 1355.52, asOf: new Date("2026-12-03T13:05:00Z") };
