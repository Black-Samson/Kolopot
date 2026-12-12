// Which token a circle saves in. On-chain a circle just stores a mint; this maps it to what
// people see. USDC (real or our devnet test USDC) and, on devnet, our "test cNGN".
import { getConfig } from "./config";

/**
 * cNGN's MAINNET mint on Solana, as CoinGecko lists it (coins/compliant-naira → platforms.solana,
 * checked 12 Dec 2026, 6 decimals). Used only to read mainnet market data from CoinGecko's
 * on-chain endpoints, clearly labelled as mainnet. Our devnet test cNGN is a different mint.
 */
export const CNGN_MAINNET_MINT = "3jiqwBQVRC5zRwHyqvnkQurebJ5RNxg3F5fXMwaxgkv8";
/** Circle's USDC mint on Solana mainnet (for the same mainnet market data). */
export const USDC_MAINNET_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export type TokenKind = "usdc" | "cngn";

export interface CircleToken {
  kind: TokenKind;
  /** "USDC", "test USDC", "test cNGN". */
  label: string;
  /** Devnet test token (no cash value). */
  test: boolean;
  decimals: 6;
}

/** The token for a circle's mint, or null if it's a mint Kolopot doesn't recognise. */
export function tokenForMint(mint: string): CircleToken | null {
  const { usdcMint, testUsdcMint, testCngnMint } = getConfig().solana;
  if (mint === usdcMint.toBase58()) return { kind: "usdc", label: "USDC", test: false, decimals: 6 };
  if (testUsdcMint && mint === testUsdcMint.toBase58()) return { kind: "usdc", label: "test USDC", test: true, decimals: 6 };
  if (testCngnMint && mint === testCngnMint.toBase58()) return { kind: "cngn", label: "test cNGN", test: true, decimals: 6 };
  return null;
}

/** Naira circles (cNGN) are available on this deployment. */
export function isCngnConfigured(): boolean {
  return getConfig().solana.testCngnMint !== null;
}
