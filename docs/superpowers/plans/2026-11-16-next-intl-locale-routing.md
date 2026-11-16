# Next-intl App Router Locale-Based Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate `bingo-game-tg-bot` from custom client-only React context i18n to official Next.js App Router localization via `next-intl` using URL locale-based routing (`/[locale]`), supporting `en` (default), `am`, `om`, and `ti` with `localePrefix: 'always'`, Next.js 16 `proxy.ts`/`middleware.ts`, and locale-aware navigation.

**Architecture:** 
1. **Locale-Based Routing**: Next.js App Router structure under `src/app/[locale]/` with static params generation for all 4 locales.
2. **Next-intl Engine**: `next.config.ts` wrapped with `createNextIntlPlugin()`, `src/i18n/routing.ts` defining `locales: ['en', 'am', 'om', 'ti']`, `defaultLocale: 'en'`, `localePrefix: 'always'`.
3. **Middleware / Proxy**: `src/middleware.ts` & `src/proxy.ts` handling locale matching while bypassing `/api/bot`, `_next`, and static assets.
4. **Structured Messages**: Flat JSON dictionaries in `src/messages/{en,am,om,ti}.json` loaded dynamically via `src/i18n/request.ts`.
5. **Locale-Aware Navigation**: `Link`, `useRouter`, and `usePathname` from `@/i18n/navigation`, enabling language switching without changing current page or losing state.

**Tech Stack:** Next.js 16.4.6 (App Router), `next-intl` 4.15.1, React 19.3.1, TypeScript 5.

---

## User Review Required

> [!IMPORTANT]
> **Route Structure Shift**: 
> All user-facing mini app pages move from `src/app/(tma)/` to `src/app/[locale]/`. Every page URL will now be prefixed with the active locale (e.g. `/en`, `/en/play`, `/am/wallet`, `/om`, `/ti`). The Telegram Webhook endpoint at `/api/bot` remains completely unlocalized and exempt from middleware rewriting.

> [!TIP]
> **Language Switching Without Page Reset**: 
> By utilizing `useRouter` and `usePathname` from `@/i18n/navigation`, when a user toggles between English and Amharic in the header or profile, the app executes `router.replace(pathname, { locale: nextLocale })` which keeps the user on `/wallet`, `/play`, or `/cartelas` seamlessly.

---

## Open Questions

None. User decisions locked in:
- Default locale: `en`
- Locales: `en`, `am`, `om`, `ti`
- Prefix: `always`
- Proxy: Next.js 16 `proxy.ts` bridge to `middleware.ts`

---

## Proposed Changes

### Component 1: `next-intl` Foundation & Config

Configure the Next.js build plugin, routing definition, request loader, and middleware/proxy.

---

#### [MODIFY] `next.config.ts`
- Wrap `nextConfig` with `createNextIntlPlugin()` from `next-intl/plugin`.

```typescript
import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {};

export default withNextIntl(nextConfig);
```

---

#### [NEW] `src/i18n/routing.ts`
- Define the routing schema using `defineRouting`:

```typescript
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "am", "om", "ti"] as const,
  defaultLocale: "en",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
```

---

#### [NEW] `src/i18n/navigation.ts`
- Export locale-aware navigation primitives:

```typescript
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
```

---

#### [NEW] `src/i18n/request.ts`
- Provide server-side message resolver:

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

---

#### [NEW] `src/middleware.ts` & `src/proxy.ts`
- Match all routes except `/api`, `_next`, `_vercel`, and static file extensions:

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

### Component 2: Message Dictionaries (`src/messages/`)

Migrate all keys from `src/lib/i18n/translations.ts` to standard JSON files.

---

#### [NEW] `src/messages/en.json`
#### [NEW] `src/messages/am.json`
#### [NEW] `src/messages/om.json`
#### [NEW] `src/messages/ti.json`

Contain clean key-value pairs for:
`lobby`, `play`, `cartelas`, `wallet`, `profile`, `support`, `activeGame`, `upcomingGames`, `round`, `players`, `prizePool`, `cartelaPrice`, `registerCartela`, `registeredCartelas`, `ready`, `playing`, `checking`, `winnerWindow`, `finished`, `cancelled`, `claimBingo`, `calledBalls`, `allNumbers`, `balance`, `bonusCartelas`, `tickets`, `deposit`, `withdraw`, `transactions`, `settings`, `sound`, `vibration`, `autoMark`, `autoBingo`, `language`, `linkPhone`, `confirm`, `cancel`, `selectCartelasToBuy`, `buySuccess`, `claimSuccess`, `claimInvalid`.

---

### Component 3: App Router Migration to `[locale]`

Restructure the Next.js App Router.

---

#### [MODIFY] `src/app/layout.tsx`
- Minimal root layout passing through children.

#### [NEW] `src/app/[locale]/layout.tsx`
- Implements `generateStaticParams()`.
- Fetches messages with `getMessages()`.
- Renders `<NextIntlClientProvider>` and `<TmaLayoutClient>`.

#### [NEW] `src/app/[locale]/tma-layout-client.tsx`
- Client wrapper containing TMA provider, header, bottom nav, and auth lifecycle.

#### [MOVE & MODIFY] Pages to `src/app/[locale]/`
- `src/app/(tma)/page.tsx` → `src/app/[locale]/page.tsx`
- `src/app/(tma)/cartelas/page.tsx` → `src/app/[locale]/cartelas/page.tsx`
- `src/app/(tma)/play/page.tsx` → `src/app/[locale]/play/page.tsx`
- `src/app/(tma)/wallet/page.tsx` → `src/app/[locale]/wallet/page.tsx`
- `src/app/(tma)/profile/page.tsx` → `src/app/[locale]/profile/page.tsx`
- [DELETE] `src/app/(tma)/` directory and files

---

### Component 4: Language Switcher & Navigation Updates

---

#### [NEW] `src/components/shared/language-switcher.tsx`
- Accessible toggle / dropdown using `useLocale()`, `usePathname()`, and `useRouter()` from `@/i18n/navigation`.

#### [MODIFY] `src/components/shared/header.tsx`
- Embed `LanguageSwitcher` pill in the header navigation.
- Update `Link` import to `@/i18n/navigation`.

#### [MODIFY] `src/components/shared/bottom-nav.tsx`
- Update `Link` import to `@/i18n/navigation`.
- Use `useTranslations()` from `next-intl`.

#### [MODIFY] `src/app/[locale]/profile/page.tsx`
- Wire language option selector to switch locale via `router.replace(pathname, { locale })`.

---

### Component 5: Feature Component Consumer Migration

Update all existing components using `useI18n()` to `useTranslations()`:
- `src/features/wallet/components/balance-card.tsx`
- `src/features/games/components/game-lobby-card.tsx`
- `src/features/games/components/winner-dialog.tsx`
- `src/features/claims/components/claim-button.tsx`
- `src/features/auth/components/phone-link-modal.tsx`
- [DELETE] `src/lib/i18n/i18n-provider.tsx` & `src/lib/i18n/translations.ts`

---

## Bite-Sized Implementation Tasks

### Task 1: Next-intl Foundation & Routing Setup
**Files:**
- Modify: `bingo-game-tg-bot/next.config.ts`
- Create: `bingo-game-tg-bot/src/i18n/routing.ts`
- Create: `bingo-game-tg-bot/src/i18n/navigation.ts`
- Create: `bingo-game-tg-bot/src/i18n/request.ts`
- Create: `bingo-game-tg-bot/src/middleware.ts`
- Create: `bingo-game-tg-bot/src/proxy.ts`

- [ ] **Step 1:** Update `next.config.ts` with `createNextIntlPlugin()`.
- [ ] **Step 2:** Create `src/i18n/routing.ts` with `locales: ['en', 'am', 'om', 'ti']`, `defaultLocale: 'en'`, `localePrefix: 'always'`.
- [ ] **Step 3:** Create `src/i18n/navigation.ts` exporting navigation primitives.
- [ ] **Step 4:** Create `src/i18n/request.ts` with `getRequestConfig`.
- [ ] **Step 5:** Create `src/middleware.ts` and `src/proxy.ts` with matcher configuration.

---

### Task 2: Translation JSON Message Files
**Files:**
- Create: `bingo-game-tg-bot/src/messages/en.json`
- Create: `bingo-game-tg-bot/src/messages/am.json`
- Create: `bingo-game-tg-bot/src/messages/om.json`
- Create: `bingo-game-tg-bot/src/messages/ti.json`

- [ ] **Step 1:** Create `src/messages/en.json` from English dictionary.
- [ ] **Step 2:** Create `src/messages/am.json` from Amharic dictionary.
- [ ] **Step 3:** Create `src/messages/om.json` from Oromo dictionary.
- [ ] **Step 4:** Create `src/messages/ti.json` from Tigrinya dictionary.

---

### Task 3: App Router Migration to `[locale]`
**Files:**
- Modify: `bingo-game-tg-bot/src/app/layout.tsx`
- Create: `bingo-game-tg-bot/src/app/[locale]/layout.tsx`
- Create: `bingo-game-tg-bot/src/app/[locale]/tma-layout-client.tsx`
- Move & Modify: `src/app/(tma)/*` → `src/app/[locale]/*`
- Delete: `src/app/(tma)/`

- [ ] **Step 1:** Refactor root `src/app/layout.tsx` to minimal passthrough.
- [ ] **Step 2:** Create `src/app/[locale]/layout.tsx` with `NextIntlClientProvider` and `generateStaticParams()`.
- [ ] **Step 3:** Create `src/app/[locale]/tma-layout-client.tsx` extracting TMA client layout logic.
- [ ] **Step 4:** Move and adapt `page.tsx`, `cartelas/page.tsx`, `play/page.tsx`, `wallet/page.tsx`, and `profile/page.tsx` into `src/app/[locale]/`.
- [ ] **Step 5:** Remove deprecated `src/app/(tma)/` folder.

---

### Task 4: Language Switcher Component & Navigation Integration
**Files:**
- Create: `bingo-game-tg-bot/src/components/shared/language-switcher.tsx`
- Modify: `bingo-game-tg-bot/src/components/shared/header.tsx`
- Modify: `bingo-game-tg-bot/src/components/shared/bottom-nav.tsx`
- Modify: `bingo-game-tg-bot/src/app/[locale]/profile/page.tsx`

- [ ] **Step 1:** Build `LanguageSwitcher` component with `useLocale`, `usePathname`, `useRouter`.
- [ ] **Step 2:** Embed `LanguageSwitcher` in `Header` and update `Link` imports.
- [ ] **Step 3:** Update `BottomNav` with `@/i18n/navigation`'s `Link` and `useTranslations`.
- [ ] **Step 4:** Update `profile/page.tsx` language selection controls.

---

### Task 5: Component Migration & Cleanup
**Files:**
- Modify: `bingo-game-tg-bot/src/features/wallet/components/balance-card.tsx`
- Modify: `bingo-game-tg-bot/src/features/games/components/game-lobby-card.tsx`
- Modify: `bingo-game-tg-bot/src/features/games/components/winner-dialog.tsx`
- Modify: `bingo-game-tg-bot/src/features/claims/components/claim-button.tsx`
- Modify: `bingo-game-tg-bot/src/features/auth/components/phone-link-modal.tsx`
- Delete: `bingo-game-tg-bot/src/lib/i18n/i18n-provider.tsx`
- Delete: `bingo-game-tg-bot/src/lib/i18n/translations.ts`

- [ ] **Step 1:** Update all feature components to consume `useTranslations()`.
- [ ] **Step 2:** Update all remaining `next/link` imports to `@/i18n/navigation`.
- [ ] **Step 3:** Safely remove old custom `i18n-provider.tsx` and `translations.ts`.

---

### Task 6: Verification & Build Check
**Files:**
- Verify: Full repository

- [ ] **Step 1:** Run `pnpm lint` (`eslint && tsc --noEmit`) to verify zero type regressions or lint errors.
- [ ] **Step 2:** Run `pnpm build` to verify Next.js builds all localized static pages and `/api/bot` cleanly.

---

## Verification Plan

### Automated Tests
```powershell
cd "d:\FILES\SELF\BINGO\bingo-game-tg-bot"
pnpm lint
pnpm build
```

### Manual Verification
1. **Locale Routing**: Visit `http://localhost:3000` -> redirects to `http://localhost:3000/en`.
2. **Locale Switching**: Click language pill in header or select Amharic in Profile -> URL changes to `/am/...` without page reload or losing state.
3. **Webhook Integrity**: `curl http://localhost:3000/api/bot` returns `{ status: "active", message: "Friends Bingo Telegram Bot Webhook" }` without being intercepted by locale redirect.
