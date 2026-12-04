import { Keypair, type Connection } from "@solana/web3.js";
import bs58 from "bs58";
import { afterEach, describe, expect, it } from "vitest";
import { resetConfigForTests } from "./config";
import {
  assertDevnet,
  createMemoryFaucetClaimStore,
  DEVNET_GENESIS_HASH,
  FAUCET_COOLDOWN_SECONDS,
  isFaucetConfigured,
  parseSecretKey,
  requestTestUsdc,
} from "./faucet";

const BASE = {
  NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: "GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz",
  NEXT_PUBLIC_USDC_MINT: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
};
const saved = { ...process.env };

function setEnv(extra: Record<string, string>) {
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, BASE, extra);
  resetConfigForTests();
}

afterEach(() => {
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, saved);
  resetConfigForTests();
});

const fakeConnection = (genesis: string) => ({ getGenesisHash: async () => genesis }) as unknown as Connection;
const faucetKey = Keypair.generate();
const devnetFaucetEnv = {
  NEXT_PUBLIC_SOLANA_CLUSTER: "devnet",
  NEXT_PUBLIC_TEST_USDC_MINT: Keypair.generate().publicKey.toBase58(),
  FAUCET_SECRET_KEY: bs58.encode(faucetKey.secretKey),
};

describe("parseSecretKey", () => {
  it("reads base58 and JSON byte arrays", () => {
    expect(parseSecretKey(bs58.encode(faucetKey.secretKey)).publicKey.equals(faucetKey.publicKey)).toBe(true);
    expect(parseSecretKey(JSON.stringify(Array.from(faucetKey.secretKey))).publicKey.equals(faucetKey.publicKey)).toBe(true);
  });
  it("rejects the wrong length", () => {
    expect(() => parseSecretKey(bs58.encode(new Uint8Array(32)))).toThrow(/64-byte/);
  });
});

describe("faucet claim store (memory)", () => {
  it("allows one claim per cooldown", async () => {
    let now = new Date("2026-12-03T10:00:00Z");
    const store = createMemoryFaucetClaimStore(() => now);
    expect(await store.claim("w", FAUCET_COOLDOWN_SECONDS)).toBe(true);
    now = new Date("2026-12-04T09:59:00Z");
    expect(await store.claim("w", FAUCET_COOLDOWN_SECONDS)).toBe(false);
    now = new Date("2026-12-04T10:00:00Z");
    expect(await store.claim("w", FAUCET_COOLDOWN_SECONDS)).toBe(true);
  });
});

describe("devnet guard", () => {
  it("is off unless cluster is devnet and a key and test mint are set", () => {
    setEnv({});
    expect(isFaucetConfigured()).toBe(false);
    setEnv({ ...devnetFaucetEnv, NEXT_PUBLIC_SOLANA_CLUSTER: "mainnet-beta" });
    expect(isFaucetConfigured()).toBe(false);
    setEnv(devnetFaucetEnv);
    expect(isFaucetConfigured()).toBe(true);
  });

  it("refuses an RPC whose genesis hash isn't devnet's, even with cluster=devnet", async () => {
    setEnv(devnetFaucetEnv);
    const mainnetGenesis = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
    await expect(assertDevnet(fakeConnection(mainnetGenesis))).rejects.toThrow(/not a devnet RPC/);
    await expect(assertDevnet(fakeConnection(DEVNET_GENESIS_HASH))).resolves.toBeUndefined();
  });

  it("requestTestUsdc returns 'disabled' on a non-devnet RPC without minting", async () => {
    setEnv(devnetFaucetEnv);
    const r = await requestTestUsdc(Keypair.generate().publicKey.toBase58(), {
      connection: fakeConnection("5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"),
      claims: createMemoryFaucetClaimStore(),
      isLinked: async () => true,
      log: () => undefined,
    });
    expect(r).toMatchObject({ ok: false, reason: "disabled" });
  });

  it("requestTestUsdc returns 'disabled' when the cluster isn't devnet", async () => {
    setEnv({ ...devnetFaucetEnv, NEXT_PUBLIC_SOLANA_CLUSTER: "mainnet-beta" });
    const r = await requestTestUsdc(Keypair.generate().publicKey.toBase58(), {
      connection: fakeConnection(DEVNET_GENESIS_HASH),
      claims: createMemoryFaucetClaimStore(),
      isLinked: async () => true,
    });
    expect(r).toMatchObject({ ok: false, reason: "disabled" });
  });

  it("rejects a bad wallet address", async () => {
    setEnv(devnetFaucetEnv);
    expect(await requestTestUsdc("nope")).toMatchObject({ ok: false, reason: "invalid_wallet" });
  });
});
