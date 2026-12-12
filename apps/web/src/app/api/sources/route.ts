// Every CoinGecko call behind the numbers on screen: endpoint, parameters, fetch time, response hash.
import { json, serverError } from "@/lib/server/http";
import { dataSources } from "@/lib/server/sources";

export async function GET(): Promise<Response> {
  try {
    return json({ ok: true, ...(await dataSources()) });
  } catch (e) {
    return serverError("GET /api/sources", e);
  }
}
