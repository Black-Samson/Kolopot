// The one way @kolopot/core talks to CoinGecko: configurable base URL + key header,
// timeout, retries with backoff on 429/5xx, and an in-process rate limiter.
// The API key is sent as a header only; it never appears in URLs, logs or errors.
import { getConfig } from "./config";

export const COINGECKO_ATTRIBUTION = {
  text: "Data provided by CoinGecko",
  url: "https://www.coingecko.com",
} as const;

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly path: string,
  ) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

export interface CoinGeckoClientOptions {
  baseUrl: string;
  apiKeyHeader: string;
  apiKey?: string | undefined;
  /** Per-attempt timeout. */
  timeoutMs?: number;
  /** Retries after the first attempt (429, 5xx, network errors, timeouts). */
  maxRetries?: number;
  /** First backoff delay; doubles each retry (plus jitter). */
  backoffMs?: number;
  /** Limit per rolling minute. Our plan allows 500/min; stay well under. */
  maxPerMinute?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export type QueryParams = Record<string, string | number | boolean>;

export interface CoinGeckoClient {
  get<T>(path: string, params?: QueryParams): Promise<T>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Simple sliding-window limiter: at most `max` calls in any 60s window, in this process. */
function createLimiter(max: number, now: () => number, sleep: (ms: number) => Promise<void>) {
  const stamps: number[] = [];
  let queue: Promise<void> = Promise.resolve();
  return function acquire(): Promise<void> {
    const next = queue.then(async () => {
      for (;;) {
        const t = now();
        while (stamps.length && t - stamps[0]! >= 60_000) stamps.shift();
        if (stamps.length < max) {
          stamps.push(t);
          return;
        }
        await sleep(60_000 - (t - stamps[0]!) + 5);
      }
    });
    queue = next.catch(() => undefined);
    return next;
  };
}

function retryAfterMs(res: Response): number | null {
  const h = res.headers.get("retry-after");
  if (!h) return null;
  const secs = Number(h);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const date = Date.parse(h);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

export function createCoinGeckoClient(opts: CoinGeckoClientOptions): CoinGeckoClient {
  const baseUrl = opts.baseUrl.replace(/\/+$/, "");
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxRetries = opts.maxRetries ?? 3;
  const backoffMs = opts.backoffMs ?? 500;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const now = opts.now ?? Date.now;
  const acquire = createLimiter(opts.maxPerMinute ?? 250, now, sleep);

  return {
    async get<T>(path: string, params: QueryParams = {}): Promise<T> {
      const url = new URL(`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
      const headers: Record<string, string> = { accept: "application/json" };
      if (opts.apiKey) headers[opts.apiKeyHeader] = opts.apiKey;

      let lastError: CoinGeckoError | undefined;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (attempt > 0) {
          const base = backoffMs * 2 ** (attempt - 1);
          await sleep(Math.max(base + Math.floor(Math.random() * base * 0.2), 0));
        }
        await acquire();

        let res: Response;
        try {
          res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
        } catch (e) {
          const reason = e instanceof Error && e.name === "TimeoutError" ? "timed out" : "network error";
          lastError = new CoinGeckoError(`CoinGecko request ${reason}`, null, path);
          continue;
        }

        if (res.ok) return (await res.json()) as T;

        lastError = new CoinGeckoError(`CoinGecko returned HTTP ${res.status}`, res.status, path);
        if (res.status === 429 || res.status >= 500) {
          const wait = retryAfterMs(res);
          if (wait !== null && attempt < maxRetries) await sleep(Math.min(wait, 60_000));
          continue;
        }
        throw lastError; // 4xx other than 429: retrying won't help
      }
      throw lastError ?? new CoinGeckoError("CoinGecko request failed", null, path);
    },
  };
}

let defaultClient: CoinGeckoClient | undefined;

/** Shared client from env config (one rate limiter per process). */
export function getCoinGeckoClient(): CoinGeckoClient {
  if (!defaultClient) {
    const { coingecko } = getConfig();
    defaultClient = createCoinGeckoClient({
      baseUrl: coingecko.baseUrl,
      apiKeyHeader: coingecko.apiKeyHeader,
      apiKey: coingecko.apiKey,
      // The public (keyless) endpoint allows far fewer calls: stay under it. Caching does the rest.
      maxPerMinute: coingecko.plan === "public" ? 20 : 250,
    });
  }
  return defaultClient;
}
