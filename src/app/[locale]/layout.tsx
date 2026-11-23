import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Geist, Noto_Sans_Ethiopic } from "next/font/google";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { AppProviders } from "@/providers/app-providers";
import { appConfig } from "@/config/app-config";
import { TmaLayoutClient } from "./tma-layout-client";
import { THEME_BOOTSTRAP_SCRIPT } from "@/providers/theme-script";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

// Variable font: one file covers every weight (previously five static weight files).
const notoSansEthiopic = Noto_Sans_Ethiopic({
  variable: "--font-noto-ethiopic",
  subsets: ["ethiopic"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: appConfig.name,
  description: "Play real-time multiplayer Bingo directly inside Telegram",
  // favicon.ico and icon.png are served from src/app (file-based metadata).
  icons: {
    apple: [{ url: "/icon.png", sizes: "512x512", type: "image/png" }],
  },
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${geistSans.variable} ${notoSansEthiopic.variable} h-full antialiased`}
    >
      <head>
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        {/* Apply the theme class before first paint (no light/dark flash). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground transition-colors duration-200 antialiased selection:bg-purple-600 selection:text-white">
        <NextIntlClientProvider messages={messages} locale={locale}>
          <AppProviders>
            <TmaLayoutClient>{children}</TmaLayoutClient>
          </AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
