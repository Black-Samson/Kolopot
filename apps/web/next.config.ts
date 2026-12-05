import type { NextConfig } from "next";

// Env: the monorepo keeps one .env at the repo root (shared with the bot and scripts). The
// dev/build/start scripts in package.json load it with Node's --env-file-if-exists, so every
// Next worker inherits it. On Vercel there's no .env file: variables come from the project settings.

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The status image reads its fonts from disk at request time; ship them with that function.
  outputFileTracingIncludes: {
    "/api/og/status/[circle]": ["./assets/fonts/*.ttf"],
  },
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
