import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// The monorepo keeps one .env at the repo root (shared with the bot and scripts). Load it
// before Next reads process.env. On Vercel, variables come from the dashboard instead.
loadEnvConfig(path.resolve(__dirname, "../.."));

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Local testing from a phone / Telegram goes through a Cloudflare quick tunnel
  // (https://<random>.trycloudflare.com). Dev only: this setting has no effect in production.
  allowedDevOrigins: ["*.trycloudflare.com"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
