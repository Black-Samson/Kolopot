// Builds an unsigned transaction for the connected wallet to sign. The browser never builds
// Kolopot instructions itself; the server checks the circle on-chain first.
import { z } from "zod";
import { Base58Key, fail, json, readBody, serverError } from "@/lib/server/http";
import { getBotConfig } from "@/lib/server/telegram";
import { buildContribute, buildCreate, buildJoin, buildPayout, parseKey, SettingsJson, TxRefused } from "@/lib/server/tx";

const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("create"), account: Base58Key, link: z.string().max(2000), settings: SettingsJson.optional() }),
  z.object({ kind: z.enum(["join", "contribute", "payout"]), account: Base58Key, circle: Base58Key }),
]);

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request. Please reload the page.");
  try {
    const account = parseKey(body.account, "wallet address");
    if (body.kind === "create") return json({ ok: true, ...(await buildCreate(account, body.link, getBotConfig().token, body.settings)) });
    const circle = parseKey(body.circle, "circle address");
    const tx =
      body.kind === "join"
        ? await buildJoin(account, circle)
        : body.kind === "contribute"
          ? await buildContribute(account, circle)
          : await buildPayout(account, circle);
    return json({ ok: true, ...tx });
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message, { reason: e.reason });
    return serverError("POST /api/tx/build", e);
  }
}
