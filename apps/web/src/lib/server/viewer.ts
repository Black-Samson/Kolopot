import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getConfig } from "@kolopot/core";

// Private circles: a member proves their wallet once (signed message), and we set an httpOnly
// cookie for that circle holding "<wallet>.<expiry>.<mac>". Pages and the API read it to decide
// whether to show names and wallets. It's a display setting, not on-chain privacy: anyone can
// still read the circle account on Solana, and the copy says so.

export const VIEWER_TTL_SECONDS = 24 * 60 * 60;
export const viewerCookieName = (circle: string) => `kpv_${circle}`;

function key(): Buffer {
  const secret = getConfig().supabase?.serviceRoleKey;
  if (!secret) throw new Error("Private circles need Supabase configured.");
  return createHmac("sha256", secret).update("kolopot:viewer:v1").digest();
}

const mac = (circle: string, wallet: string, exp: number) =>
  createHmac("sha256", key()).update(`${circle}|${wallet}|${exp}`).digest("base64url");

export function signViewer(circle: string, wallet: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + VIEWER_TTL_SECONDS;
  return `${wallet}.${exp}.${mac(circle, wallet, exp)}`;
}

/** The wallet the cookie was issued to, or null if missing, expired or forged. */
export function verifyViewer(circle: string, token: string | undefined | null, now = Date.now()): string | null {
  if (!token) return null;
  const [wallet, expText, sig] = token.split(".");
  const exp = Number(expText);
  if (!wallet || !sig || !Number.isInteger(exp) || exp * 1000 < now) return null;
  try {
    const want = Buffer.from(mac(circle, wallet, exp));
    const got = Buffer.from(sig);
    return want.length === got.length && timingSafeEqual(want, got) ? wallet : null;
  } catch {
    return null;
  }
}

/** Read the viewer cookie for `circle` from a raw Cookie header. */
export function viewerFromCookieHeader(circle: string, header: string | null): string | null {
  if (!header) return null;
  const name = viewerCookieName(circle);
  const pair = header
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${name}=`));
  return verifyViewer(circle, pair ? decodeURIComponent(pair.slice(name.length + 1)) : null);
}
