# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The rules in AGENTS.md apply. This file adds commands and corrects details where AGENTS.md is out of date. Cross-client contracts (response envelope, socket events, game lifecycle) are in `../CLAUDE.md`.

## Commands (pnpm)

```bash
pnpm dev                     # next dev (expose over HTTPS for Telegram: cloudflared tunnel --url http://localhost:3000)
pnpm build
pnpm lint                    # eslint && tsc --noEmit (both required)
pnpm test                    # node:test via tsx over src/__tests__/**/*.test.ts
pnpm exec tsx --tsconfig tsconfig.json --test src/__tests__/games-contracts.test.ts   # single test file
```

Tests are plain `node:test` + `tsx` (no Jest/Vitest). They cover pure domain logic and backend contracts, including `i18n-parity.test.ts`, which fails if a key is missing from any of `src/messages/{en,am,om,ti}.json`.

## Actual layout (AGENTS.md §2 tree is outdated)

- Routes live under `src/app/[locale]/…` (`play`, `cartelas`, `wallet`, `history`, `leaderboard`, `notifications`, `profile`, `settings`, `support`, `more`), not a `(tma)` group. next-intl routing (`src/i18n/routing.ts`): locales `en, am, om, ti`, **default `am`**, `localePrefix: "always"`. `src/proxy.ts` (Next 16 replacement for middleware) runs the next-intl middleware and excludes `/api`.
- Feature slices in `src/features/<feature>/` expose `<feature>.api.ts` (transport), `<feature>.queries.ts` (TanStack Query), `<feature>.types.ts`, and `index.ts` (public surface). The live arena is split into `features/games/live-state-engine.ts`, `live-presentation-phase.ts`, `big-game-phase.ts`, and hooks (`use-arena-socket-sync.ts`, `use-arena-marks.ts`).

## Auth & BFF flow

The browser never calls the backend directly for REST and never sees backend tokens in JS:

1. NextAuth v4 (`src/lib/auth/next-auth.ts`) has Credentials providers `credentials` (phone+password), `register` (OTP), `telegram` (verifies `initData` with backend `auth/telegram/start`), and `telegram-complete` (phone-link completion). Backend access/refresh tokens are stored in the encrypted NextAuth JWT cookie.
2. Client code calls `/api/bff/<backend path>` through `src/lib/http/api-client.ts` (native fetch, also sends `x-telegram-init-data`). `src/app/api/bff/[...path]/route.ts` resolves the access token (`lib/auth/bff-session.ts`: refresh via the backend, then a fallback re-auth from fresh `initData` ≤ 2h old) and proxies upstream. It blocks `auth/login|register|refresh|logout|verify-otp|telegram/*`, `admin/*`, `telegram/*`, `sms/*`, and `metrics`. `BUSINESS_401_PATHS` lists endpoints whose 401 means "wrong password/OTP" instead of an expired session — add new ones there or users get signed out.
3. The socket gets its JWT from `GET /api/auth/socket-token`, then connects straight to `${NEXT_PUBLIC_SOCKET_URL}/realtime` (`src/lib/socket/`).

`/api/telebirr-receipt/[ref]` is a server-side receipt fetch/parse used by the deposit flow (`lib/telebirr/`). Server-only env: `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, optional `BACKEND_API_URL` (defaults to `NEXT_PUBLIC_API_URL`).
