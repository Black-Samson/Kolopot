// Runs the Next.js CLI with the repo-root .env loaded (the monorepo keeps one .env, shared
// with the bot and scripts). Every Next worker inherits it. If there's no .env (Vercel), it
// just runs Next: variables then come from the project settings.
//   node scripts/next-with-env.mjs dev|build|start
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

// `next dev` talks to Telegram as the separate dev bot (TELEGRAM_DEV_BOT_TOKEN in .env), so
// local testing never touches the production bot or its webhook. Without a dev token the
// production token is removed: the pages still run, the Telegram parts don't. build/start
// are untouched.
if (process.argv[2] === "dev" && process.env.TELEGRAM_DEV_BOT_TOKEN) {
  process.env.TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_DEV_BOT_TOKEN;
  process.env.TELEGRAM_BOT_USERNAME = process.env.TELEGRAM_DEV_BOT_USERNAME ?? "";
  console.log("Using the dev bot (TELEGRAM_DEV_BOT_TOKEN).");
} else if (process.argv[2] === "dev") {
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_BOT_USERNAME;
  console.log("Note: no TELEGRAM_DEV_BOT_TOKEN in .env. Local dev never uses the production bot, so Telegram features are off.");
}

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], { stdio: "inherit", env: process.env });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
