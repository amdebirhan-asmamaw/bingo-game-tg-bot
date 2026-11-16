# Next-intl App Router Locale-Based Routing Design Spec

**Date:** 2026-11-16  
**Status:** Approved by User  
**Target:** `bingo-game-tg-bot` (Telegram Mini App)  
**Dependencies:** `next-intl` (v4.15.1), `next` (v16.4.6 App Router)

---

## 1. Overview & Goals

The Friends Bingo Telegram Mini App is a Next.js 16 application. Rather than relying on a custom client-only React Context for internationalization, the application will adopt official Next.js App Router localization via **`next-intl`**, using URL locale-based routing.

### User Requirements
- **Default Locale:** `en` (English)
- **Supported Locales:** `en`, `am` (Amharic), `om` (Afaan Oromoo), `ti` (Tigrinya)
- **Prefix Strategy:** `always` (all routes will explicitly be prefixed with the locale, e.g. `/en`, `/en/play`, `/am/wallet`, etc.)
- **Next.js 16 Support:** Configure both `middleware.ts` and `proxy.ts` (Next.js 16 proxy convention).
- **Navigation:** Use locale-aware navigation (`Link`, `useRouter`, `usePathname` from `@/i18n/navigation`) ensuring language changes preserve the user's active screen.

---

## 2. Architecture & File Layout

```text
src/
├── messages/
│   ├── en.json
│   ├── am.json
│   ├── om.json
│   └── ti.json
├── i18n/
│   ├── routing.ts      # defineRouting configuration
│   ├── navigation.ts   # Locale-aware Link, useRouter, usePathname, redirect
│   └── request.ts      # getRequestConfig server loader
├── middleware.ts       # next-intl middleware for URL routing & locale detection
├── proxy.ts            # Next.js 16 proxy convention bridge
├── components/
│   └── shared/
│       ├── language-switcher.tsx # Quick-switch locale dropdown / pill
│       └── ...
└── app/
    ├── api/
    │   └── bot/route.ts      # Webhook endpoint (excluded from locale matching)
    ├── layout.tsx            # Global HTML root layout
    └── [locale]/
        ├── layout.tsx        # NextIntlClientProvider + TmaLayout
        ├── page.tsx          # Main Lobby
        ├── cartelas/page.tsx # Cartela selection & purchase
        ├── play/page.tsx     # Active game board
        ├── wallet/page.tsx   # Deposits & Withdrawals
        └── profile/page.tsx  # User Profile & Language Selector
```

---

## 3. Configuration Details

### 3.1 Routing Definition (`src/i18n/routing.ts`)
```typescript
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "am", "om", "ti"] as const,
  defaultLocale: "en",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
```

### 3.2 Navigation Helpers (`src/i18n/navigation.ts`)
```typescript
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
```

### 3.3 Request Configuration (`src/i18n/request.ts`)
```typescript
import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`@/messages/${locale}.json`)).default,
  };
});
```

### 3.4 Next.js Plugin Configuration (`next.config.ts`)
```typescript
import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  /* existing config */
};

export default withNextIntl(nextConfig);
```

### 3.5 Middleware & Proxy (`src/middleware.ts` & `src/proxy.ts`)
```typescript
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
```
And in `src/proxy.ts`:
```typescript
export { default, config } from "./middleware";
```

---

## 4. Message Files Migration

Convert `src/lib/i18n/translations.ts` dictionary objects into standard structured JSON files:
- `src/messages/en.json`
- `src/messages/am.json`
- `src/messages/om.json`
- `src/messages/ti.json`

Each message file will be organized into logical namespaces:
- `common`: `confirm`, `cancel`, `language`, `settings`, `support`, etc.
- `navigation`: `lobby`, `play`, `cartelas`, `wallet`, `profile`
- `lobby`: `activeGame`, `upcomingGames`, `round`, `players`, `prizePool`, `cartelaPrice`
- `game`: `calledBalls`, `allNumbers`, `claimBingo`, `winnerWindow`, `ready`, `playing`, `checking`, `finished`, `cancelled`
- `wallet`: `balance`, `bonusCartelas`, `tickets`, `deposit`, `withdraw`, `transactions`
- `profile`: `sound`, `vibration`, `autoMark`, `autoBingo`, `linkPhone`

---

## 5. App Router & Layout Restructure

### 5.1 Root Layout (`src/app/layout.tsx`)
A minimal passthrough HTML wrapper:
```tsx
import "./globals.css";
import { ReactNode } from "react";

export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
```

### 5.2 Locale Layout (`src/app/[locale]/layout.tsx`)
```tsx
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getMessages, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import TmaLayoutClient from "./tma-layout-client";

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
    <html lang={locale} className="dark">
      <body>
        <NextIntlClientProvider messages={messages} locale={locale}>
          <TmaLayoutClient>{children}</TmaLayoutClient>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

---

## 6. Language Switcher Component & Navigation

Create `src/components/shared/language-switcher.tsx`:
```tsx
"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Locale, routing } from "@/i18n/routing";

const LOCALE_LABELS: Record<Locale, { label: string; flag: string }> = {
  en: { label: "English", flag: "🇬🇧" },
  am: { label: "አማርኛ", flag: "🇪🇹" },
  om: { label: "Afaan Oromoo", flag: "🇪🇹" },
  ti: { label: "ትግርኛ", flag: "🇪🇹" },
};

export function LanguageSwitcher() {
  const currentLocale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();

  const handleSelect = (nextLocale: Locale) => {
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    /* Render accessible language toggle / selector */
  );
}
```

---

## 7. Migration of Consumers

Replace `useI18n` with `useTranslations` and `next/link` with `@/i18n/navigation`:
1. `src/components/shared/bottom-nav.tsx`
2. `src/components/shared/header.tsx`
3. `src/features/wallet/components/balance-card.tsx`
4. `src/features/games/components/game-lobby-card.tsx`
5. `src/features/games/components/winner-dialog.tsx`
6. `src/features/claims/components/claim-button.tsx`
7. `src/features/auth/components/phone-link-modal.tsx`
8. `src/app/[locale]/page.tsx`
9. `src/app/[locale]/cartelas/page.tsx`
10. `src/app/[locale]/wallet/page.tsx`
11. `src/app/[locale]/profile/page.tsx`

---

## 8. Verification Strategy
1. **TypeScript & ESLint Verification:**
   `pnpm lint` ensures zero type discrepancies across all modified files.
2. **Build Verification:**
   `pnpm build` generates all static routes for all 4 locales (`/en`, `/am`, `/om`, `/ti`, `/en/play`, `/am/play`, etc.) and proves `/api/bot` is preserved.
3. **Locale Switcher Runtime Behavior:**
   Switching locale via Header and Profile navigates to the same sub-path under the new locale (e.g. `/en/cartelas` -> `/am/cartelas`).
