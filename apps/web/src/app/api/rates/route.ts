// Live ₦ per USDC from CoinGecko (cached 60 s in core), or null if unavailable.
import { ngnRate } from "@/lib/server/circle-json";
import { json } from "@/lib/server/http";

export async function GET(): Promise<Response> {
  return json({ ok: true, rate: await ngnRate() });
}
