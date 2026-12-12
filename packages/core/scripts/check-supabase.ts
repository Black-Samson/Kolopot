// Checks that the migrations in supabase/migrations/ have been applied: all 9 tables exist, the
// server key can read them, and Row Level Security is ON with no policies on each.
//
//   pnpm --filter @kolopot/core check-supabase
//
// Never prints the Supabase URL or key: only which kind of key is configured.
// Read-only: it counts rows and reads Postgres's catalog; it writes nothing.
import { getConfig, getSupabase } from "../src/index";

const TABLES = [
  "users",
  "link_nonces",
  "circles",
  "rate_cache",
  "p2p_rates",
  // 0002_tx_and_faucet.sql
  "processed_txs",
  "faucet_claims",
  // 0004_web_circles.sql
  "circle_profiles",
  "faucet_ip_claims",
] as const;

async function main() {
  const cfg = getConfig().supabase;
  const db = getSupabase();
  if (!cfg || !db) {
    console.error("Supabase is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.");
    process.exit(1);
  }
  const keyKind = cfg.serviceRoleKey.startsWith("sb_secret_") ? "new secret key (sb_secret_…)" : "legacy service_role key";
  console.log(`Supabase configured. Key type: ${keyKind}. (URL and key not shown.)\n`);

  let ok = true;

  console.log("1. Tables exist and the server can read them");
  for (const table of TABLES) {
    // A real GET, not a HEAD count: HEAD requests return 204 even for tables that don't exist.
    const { count, error } = await db.from(table).select("*", { count: "exact" }).limit(0);
    if (error) {
      ok = false;
      console.log(`  ✗ ${table}: ${error.message || error.code || "not reachable"}`);
    } else {
      console.log(`  ✓ ${table} (${count ?? 0} rows)`);
    }
  }

  console.log("\n2. Row Level Security is on, with no policies (public keys get nothing)");
  const { data, error } = await db.rpc("kolopot_rls_status");
  if (error) {
    ok = false;
    console.log(`  ✗ Could not read RLS status: ${error.message}`);
    console.log("    Has the whole migration been run? It creates the kolopot_rls_status() function.");
  } else {
    const rows = (data ?? []) as { table_name: string; rls_enabled: boolean; policy_count: number }[];
    for (const table of TABLES) {
      const row = rows.find((r) => r.table_name === table);
      if (!row) {
        ok = false;
        console.log(`  ✗ ${table}: not found`);
      } else if (!row.rls_enabled) {
        ok = false;
        console.log(`  ✗ ${table}: RLS is OFF`);
      } else if (row.policy_count > 0) {
        ok = false;
        console.log(`  ✗ ${table}: RLS on, but has ${row.policy_count} policies (expected none)`);
      } else {
        console.log(`  ✓ ${table}: RLS on, 0 policies`);
      }
    }
  }

  console.log(ok ? "\nAll good: schema applied and locked down." : "\nSomething is missing. See the ✗ lines above.");
  process.exit(ok ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(`check-supabase failed: ${e instanceof Error ? e.message : "unknown error"}`);
  process.exit(1);
});
