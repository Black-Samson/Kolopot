// The text a member signs to see a private circle's names and wallets. Shared by the browser
// (which asks the wallet to sign it) and the server (which checks the signature). No secrets.
export function unlockMessage(circle: string, wallet: string, issuedAt: string): string {
  return `Kolopot: show member details\nCircle: ${circle}\nWallet: ${wallet}\nTime: ${issuedAt}\nThis only proves the wallet is yours. It costs nothing.`;
}
