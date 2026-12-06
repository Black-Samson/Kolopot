// Demo links on the landing page ("Try it").

/**
 * A devnet circle kept mid-round for "See a live circle", made by
 * `pnpm --filter @kolopot/core devnet:setup` on 6 Dec 2026: round 1 paid and released, round 2
 * with 2 of 3 paid. The unpaid member's key exists only in the maintainer's local keypairs/, so
 * nobody else can move it on.
 */
export const DEMO_CIRCLE = "fnEu38L2GPoGMZtQv9Mj9wu2iEmxnHMgPLGPxYkKK4y";

/**
 * Invite link to the public demo Telegram group (https://t.me/+…). Null until it's set: the
 * "Join the demo group" button is hidden and the guide says to use your own group instead.
 */
export const DEMO_GROUP_URL: string | null = null;
