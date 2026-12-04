import "server-only";
import { z } from "zod";
import { log } from "./telegram";

/** JSON response; bigint values become strings. */
export function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v)), {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
}

/** A plain-English error the user can read. */
export const fail = (status: number, message: string, extra: Record<string, unknown> = {}) =>
  json({ ok: false, message, ...extra }, { status });

/** Parse a JSON body with a Zod schema; null if it's not valid. */
export async function readBody<T>(req: Request, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const r = schema.safeParse(await req.json());
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Log the real error server-side and return a generic message. */
export function serverError(where: string, e: unknown): Response {
  log(`${where}: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
  return fail(500, "Something went wrong on our side. Please try again in a minute.");
}

export const Base58Key = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
