// The slice of @kolopot/core the bot uses. createBot() takes this as a parameter, so tests
// can pass fakes and the bot never reaches Solana or Supabase except through core.
import * as core from "@kolopot/core";
import type { ChatCircle, CircleView, FaucetResult, MemberCircle } from "@kolopot/core";
import type { NgnRate } from "./messages";

export interface BotCore {
  getCircle(address: string): Promise<CircleView | null>;
  getCircleForChat(chatId: number): Promise<ChatCircle | null>;
  getChatForCircle(circle: string): Promise<ChatCircle | null>;
  attachCircleToChat(input: { circle: string; chatId: number; name: string | null; createdBy: number | null }): Promise<void>;
  /** Detach the chat's current circle (dev tool). Returns what was detached, or null. */
  detachChatCircle(chatId: number): Promise<ChatCircle | null>;
  findCirclesForWallet(wallet: string): Promise<MemberCircle[]>;
  getUsernamesForWallets(wallets: string[]): Promise<Map<string, string>>;
  rememberUsername(userId: number, username: string | null): Promise<void>;
  createLinkNonce(userId: number): Promise<{ nonce: string; expiresAt: Date }>;
  getLinkedWallet(userId: number): Promise<string | null>;
  /** ₦ per USDC from CoinGecko, or null if unavailable (never a made-up value). */
  getNgnRate(): Promise<NgnRate>;
  /** The real USDC mint the app uses; circles on another mint are test circles. */
  usdcMint(): string;
  /** Devnet faucet configured? (No network call.) */
  faucetEnabled(): boolean;
  /** Mint 100 test USDC to a linked wallet (devnet only, once per 24 h). */
  requestTestUsdc(wallet: string): Promise<FaucetResult>;
  /** Solana Explorer link for a transaction on the configured cluster. */
  explorerTxUrl(signature: string): string;
  /** Name and admin saved when the circle was created on the website, or null. */
  getCircleProfile(circle: string): Promise<{ name: string; adminWallet: string } | null>;
  /** Token mints a circle may use to be attached to a group (USDC, and devnet test USDC). */
  groupMints(): string[];
}

/** The real implementation, backed by @kolopot/core (reads env on first use). */
export function createCore(log: (msg: string) => void = console.error): BotCore {
  return {
    getCircle: (address) => core.getCircle(address),
    getCircleForChat: (chatId) => core.getCircleForChat(chatId),
    getChatForCircle: (circle) => core.getChatForCircle(circle),
    attachCircleToChat: (input) => core.attachCircleToChat(input),
    detachChatCircle: (chatId) => core.detachChatCircle(chatId),
    findCirclesForWallet: (wallet) => core.findCirclesForWallet(wallet),
    getUsernamesForWallets: (wallets) => core.getUsernamesForWallets(wallets),
    rememberUsername: (userId, username) => core.rememberUsername(userId, username),
    createLinkNonce: (userId) => core.createLinkNonce(userId),
    getLinkedWallet: (userId) => core.getLinkedWallet(userId),
    async getNgnRate() {
      try {
        const r = await core.getLiveRates();
        return { ngnPerUsdc: r.usdc.ngn, asOf: r.usdc.lastUpdatedAt };
      } catch (e) {
        log(`CoinGecko rate unavailable: ${e instanceof Error ? e.message : String(e)}`);
        return null;
      }
    },
    usdcMint: () => core.getConfig().solana.usdcMint.toBase58(),
    faucetEnabled: () => core.isFaucetConfigured(),
    requestTestUsdc: (wallet) => core.requestTestUsdc(wallet, { log }),
    explorerTxUrl: (signature) => core.explorerTxUrl(signature),
    async getCircleProfile(circle) {
      const p = await core.getCircleProfile(circle);
      return p ? { name: p.name, adminWallet: p.adminWallet } : null;
    },
    groupMints() {
      const { usdcMint, testUsdcMint } = core.getConfig().solana;
      return [usdcMint.toBase58(), ...(testUsdcMint ? [testUsdcMint.toBase58()] : [])];
    },
  };
}
