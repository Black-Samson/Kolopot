// Website create (no Telegram): build create_circle for the connected wallet and return a
// signed ticket for /api/web/circles/confirm. See lib/server/web-create.ts.
import { fail, json, readBody, serverError } from "@/lib/server/http";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { buildWebCreate, WebCreateBody } from "@/lib/server/web-create";

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, WebCreateBody);
  if (!body) return fail(400, "Something in the form wasn't filled in correctly. Please check it and try again.");
  try {
    const account = parseKey(body.account, "wallet address");
    return json({ ok: true, ...(await buildWebCreate(account, body)) });
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message, { reason: e.reason });
    return serverError("POST /api/web/circles/build", e);
  }
}
