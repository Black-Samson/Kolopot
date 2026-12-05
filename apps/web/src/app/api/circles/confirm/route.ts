// After a create_circle transaction confirms: check it on-chain, then attach the circle to the
// group chat and announce it there.
//
// Trust model: the browser sends the signature and the signed /newcircle link. We trust
// neither blindly:
//   - the link's HMAC proves the bot issued it to user `by` in group `chat` with these
//     parameters (nobody can hand-edit chat/by);
//   - the transaction's CircleCreated event (decoded from the chain) names the circle;
//   - the circle account on-chain must have admin == the wallet `by` has linked *now*, and the
//     same amount, seats and period as the link, and its token must be USDC (or our devnet test USDC).
// Only then is the chat ↔ circle mapping stored.
import {
  attachCircleToChat,
  claimTx,
  getChatForCircle,
  getCircle,
  getCircleForChat,
  getConfig,
  getLinkedWallet,
  releaseTx,
  SignatureSchema,
} from "@kolopot/core";
import type { CircleSettings } from "@kolopot/bot";
import { z } from "zod";
import { waitForTxEvents } from "@/lib/server/events";
import { fail, json, readBody, serverError } from "@/lib/server/http";
import { getBotConfig, getNotifier } from "@/lib/server/telegram";
import { settingsFor, SettingsJson, TxRefused } from "@/lib/server/tx";
import { webUrl } from "@/lib/server/web-url";

const Body = z.object({ signature: SignatureSchema, link: z.string().max(2000), settings: SettingsJson.optional() });

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request. Please reload the page.");
  try {
    // One hour of grace past the link's expiry: the transaction was built while it was valid.
    const { link, settings } = settingsFor(body.link, getBotConfig().token, body.settings, new Date(Date.now() - 60 * 60 * 1000));
    return await attach({ ...link, ...settings }, body.signature);
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message);
    return serverError("POST /api/circles/confirm", e);
  }
}

async function attach(
  link: CircleSettings & { chatId: number; createdBy: number },
  signature: string,
): Promise<Response> {
  const r = await waitForTxEvents(signature);
  if (!r.ok) {
    return fail(400, r.reason === "failed" ? "That transaction failed, so no circle was created." : "We couldn't find that transaction yet. Please try again in a moment.");
  }
  const created = r.events.find((e) => e.kind === "circleCreated");
  if (!created) return fail(400, "That transaction didn't create a circle.");

  const circle = await getCircle(created.circle);
  if (!circle) return fail(400, "We couldn't find the new circle on-chain.");

  const linked = await getLinkedWallet(link.createdBy);
  if (!linked || circle.admin !== linked || created.admin !== linked) {
    return fail(403, "This circle wasn't created by the wallet linked to the person who sent /newcircle.");
  }
  if (
    circle.contributionAmount !== link.amount ||
    circle.maxMembers !== link.members ||
    circle.periodSeconds !== link.periodSeconds
  ) {
    return fail(400, "This circle's settings don't match what was chosen.");
  }
  // Only USDC (or our devnet test USDC): a circle built by hand on any other token is refused.
  const { usdcMint, testUsdcMint } = getConfig().solana;
  if (circle.mint !== usdcMint.toBase58() && circle.mint !== testUsdcMint?.toBase58()) {
    return fail(400, "This circle doesn't use USDC, so it can't be added to the group.");
  }

  const already = await getChatForCircle(circle.address);
  if (already && already.chatId !== link.chatId) return fail(409, "This circle already belongs to another group.");
  const result = { ok: true, circle: circle.address, joinUrl: `${webUrl()}/c/${circle.address}/join` };
  if (already) return json(result); // confirmed twice: nothing more to do

  const current = await getCircleForChat(link.chatId);
  if (current && current.circle !== circle.address) {
    const c = await getCircle(current.circle);
    if (c && c.status !== "completed") return fail(409, "This group already has a circle running. Finish it before starting another.");
  }

  await attachCircleToChat({ circle: circle.address, chatId: link.chatId, name: link.name, createdBy: link.createdBy });
  if (await claimTx(signature)) {
    try {
      await getNotifier().notifyCircleCreated({ circle: circle.address });
    } catch (e) {
      await releaseTx(signature).catch(() => undefined);
      throw e;
    }
  }
  return json(result);
}
