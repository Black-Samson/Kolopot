import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  buildCreateCircleTx,
  defaultCircleMint,
  getConfig,
  GoalInput,
  normaliseGoal,
  type CircleGoal,
} from "@kolopot/core";
import { validateCircleSettings } from "@kolopot/bot";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { needSol, SettingsJson, toJson, TxRefused, type TxJson } from "./tx";

// Creating a circle from the website (no Telegram link). The server builds create_circle with
// a random circle id and hands back a signed "ticket" naming that circle, its admin and the
// chosen labels. /confirm only saves the name/goal for a circle when the ticket is valid AND
// the chain shows that circle created by that admin with those settings. Someone who replays
// another person's transaction signature has no ticket, so can't rename their circle.

export const WebCreateBody = z.object({
  account: z.string(),
  settings: SettingsJson,
  goal: GoalInput.optional(),
  isPrivate: z.boolean().optional(),
});

const Ticket = z.object({
  v: z.literal(1),
  circle: z.string(),
  admin: z.string(),
  mint: z.string(),
  name: z.string(),
  amount: z.string(),
  members: z.number(),
  periodSeconds: z.number(),
  goal: z.object({ label: z.string().nullable(), category: z.string().nullable(), targetDate: z.string().nullable() }).nullable(),
  isPrivate: z.boolean(),
  exp: z.number(),
});
export type WebTicket = Omit<z.infer<typeof Ticket>, "goal"> & { goal: CircleGoal | null };

const TICKET_TTL_MS = 2 * 60 * 60 * 1000;

function key(): Buffer {
  // Derived from a server secret that every deployment already has. Web circles need Supabase
  // anyway (to store the profile), so its server key is always set when this runs.
  const secret = getConfig().supabase?.serviceRoleKey;
  if (!secret) throw new Error("Web circles need Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  return createHmac("sha256", secret).update("kolopot:web-create-ticket:v1").digest();
}

const mac = (payload: string) => createHmac("sha256", key()).update(payload).digest("base64url");

export function signTicket(t: WebTicket): string {
  const payload = Buffer.from(JSON.stringify(t)).toString("base64url");
  return `${payload}.${mac(payload)}`;
}

export function verifyTicket(ticket: string, now = Date.now()): WebTicket | null {
  const [payload, sig] = ticket.split(".");
  if (!payload || !sig) return null;
  const want = Buffer.from(mac(payload));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const t = Ticket.parse(JSON.parse(Buffer.from(payload, "base64url").toString()));
    if (t.exp < now) return null;
    return t as WebTicket;
  } catch {
    return null;
  }
}

export async function buildWebCreate(
  account: PublicKey,
  body: z.infer<typeof WebCreateBody>,
): Promise<TxJson & { ticket: string }> {
  const settings = { ...body.settings, name: body.settings.name.trim(), amount: BigInt(body.settings.amount) };
  const problem = validateCircleSettings(settings);
  if (problem) throw new TxRefused(problem, "invalid_settings");
  const goal = normaliseGoal(body.goal);
  if (goal?.targetDate && goal.targetDate < new Date().toISOString().slice(0, 10)) {
    throw new TxRefused("Pick a target date in the future.", "invalid_goal");
  }
  await needSol(account, 0.004 * LAMPORTS_PER_SOL);
  const circleId = randomBytes(8).readBigUInt64LE() & 0x7fff_ffff_ffff_ffffn;
  const mint = defaultCircleMint();
  const built = await buildCreateCircleTx({
    admin: account,
    circleId,
    contributionAmount: settings.amount,
    maxMembers: settings.members,
    periodSeconds: settings.periodSeconds,
    mint,
  });
  const ticket = signTicket({
    v: 1,
    circle: built.circle.toBase58(),
    admin: account.toBase58(),
    mint: mint.toBase58(),
    name: settings.name,
    amount: settings.amount.toString(),
    members: settings.members,
    periodSeconds: settings.periodSeconds,
    goal,
    isPrivate: body.isPrivate ?? false,
    exp: Date.now() + TICKET_TTL_MS,
  });
  return { ...toJson(built, { circle: built.circle.toBase58() }), ticket };
}
