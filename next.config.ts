import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import { validateProductionBuildEnv, validateProductionRuntimeEnv } from "./src/config/production-env.mjs";

const withNextIntl = createNextIntlPlugin();

const ONE_WEEK = 60 * 60 * 24 * 7;

const nextConfig: NextConfig = {
  output: "standalone",
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    // Import only the icons actually used instead of the whole icon packs.
    optimizePackageImports: ["lucide-react"],
  },
  async headers() {
    return [
      {
        source: "/api/:scope(auth|bff|telebirr-receipt)/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        // Sounds and brand images change rarely; let the Telegram webview cache them.
        source: "/:file(sounds/.*|app-logo\.png|telegram-webapp-banner\.png)",
        headers: [
          {
            key: "Cache-Control",
            value: `public, max-age=${ONE_WEEK}, stale-while-revalidate=${ONE_WEEK}`,
          },
        ],
      },
    ];
  },
};

export default function config(phase: string) {
  if (phase === PHASE_PRODUCTION_BUILD) validateProductionBuildEnv();
  if (phase === PHASE_PRODUCTION_SERVER) validateProductionRuntimeEnv();
  return withNextIntl(nextConfig);
}
