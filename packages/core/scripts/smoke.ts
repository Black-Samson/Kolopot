// Reads a real devnet circle through @kolopot/core and prints getCircle's output.
//
//   pnpm --filter @kolopot/core smoke <circle-pubkey>
import { formatUsdcWithUnit, getCircle } from "../src/index";

async function main() {
  const address = process.argv[2];
  if (!address) {
    console.error("Usage: pnpm --filter @kolopot/core smoke <circle-pubkey>");
    process.exit(1);
  }
  const circle = await getCircle(address);
  if (!circle) {
    console.error(`No Kolopot circle found at ${address}`);
    process.exit(1);
  }

  // bigint → string so it prints as JSON.
  console.log(JSON.stringify(circle, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v), 2));

  const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
  console.log(`\nStatus: ${circle.status}`);
  if (circle.status === "active") {
    console.log(`Round ${circle.currentRound + 1} of ${circle.totalRounds}`);
  }
  console.log(`Pot: ${formatUsdcWithUnit(circle.potSize)} (each pays ${formatUsdcWithUnit(circle.contributionAmount)})`);
  for (const m of circle.members) {
    const state = m.paid ? "paid ✅" : circle.status === "active" ? "waiting ⏳" : "";
    const tags = [m.isNextRecipient ? "next" : "", m.received ? "received ✔" : ""].filter(Boolean).join(", ");
    console.log(`  ${m.slot + 1}. ${short(m.wallet)} ${state}${tags ? ` (${tags})` : ""}`);
  }
  if (circle.waitingOn.length) console.log(`Waiting on: ${circle.waitingOn.map(short).join(", ")}`);
  if (circle.roundComplete) console.log("Everyone has paid: the pot can be released.");
  if (circle.vaultBalance !== null) console.log(`Vault holds: ${formatUsdcWithUnit(circle.vaultBalance)}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
