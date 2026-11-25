import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin();

const ONE_WEEK = 60 * 60 * 24 * 7;

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    // Import only the icons actually used instead of the whole icon packs.
    optimizePackageImports: ["lucide-react", "@phosphor-icons/react"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // Sounds and brand images change rarely; let the Telegram webview cache them.
        source: "/:file(sounds/.*|app-logo\\.png|telegram-webapp-banner\\.png)",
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

export default withNextIntl(nextConfig);
