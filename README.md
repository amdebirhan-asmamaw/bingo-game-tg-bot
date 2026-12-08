# Friends Bingo — Telegram Mini App (TMA)

The official **Telegram Mini App (TMA)** for the **Friends Bingo** gaming platform. This project provides a native Telegram player entry point alongside the existing Flutter mobile application. The Telegram Bot webhook and commands are owned by `Friends-bingo-backend` (`POST /telegram/webhook`).

---

## Architecture Overview

```mermaid
flowchart TD
    User([Telegram User]) -->|Opens Mini App| TMA[Next.js 16 + React 19 Mini App\nGame Lobby, Live Arena, Wallet]

    subgraph Telegram_Platform["Telegram Platform"]
        TMA
    end

    subgraph Friends_Bingo_Backend["Friends Bingo Backend (NestJS)"]
        AuthService["Auth & Telegram Verification\nPOST /auth/telegram/start"]
        GameEngine["Game Engine & Lifecycle\nAuto-Call, Round Scheduling"]
        WalletService["Wallet & Transactions\nTelebirr, CBE, Awash, BOA"]
        RealtimeGW["Socket.IO Gateway\n/realtime namespace"]
        BotWebhook["Telegram Bot Webhook\nPOST /telegram/webhook"]
    end

    TMA -->|HMAC initData Auth| AuthService
    TMA -->|REST API v1| GameEngine
    TMA -->|REST API v1| WalletService
    TMA <-->|Bidirectional WebSocket| RealtimeGW
```

---

## Key Features

1. **Telegram-Native Authentication**:
   - Zero-friction one-tap sign-in using cryptographically verified Telegram `initData` (HMAC-SHA256).
   - Automatic account linking with Ethiopian mobile numbers (`+251...`) via SMS OTP challenge or Telegram Contact Sharing.
2. **Real-time Live Bingo Arena**:
   - Full 75-ball standard Bingo engine connected to the backend's `/realtime` Socket.IO gateway.
   - Live drawn ball strip with animated letter-number chimes (`B-12`, `I-25`, etc.).
   - Interactive 5x5 B-I-N-G-O Cartelas with tactile dabbing (touch marks) and automatic pattern evaluation.
   - Responsive **BINGO!** claim button with native device haptics.
   - Real-time winner celebration dialog showing the winning cartela and prize distribution.
3. **Cartela Catalog & Registration**:
   - Live registration grid for active `READY` games.
   - Support for multiple cartela purchases per game using cash wallet or bonus cartelas.
4. **Comprehensive Wallet & Ethiopian Banking**:
   - Full deposit flow for **Telebirr**, **CBE (Commercial Bank of Ethiopia)**, **Awash Bank**, and **Bank of Abyssinia (BOA)**.
   - Step-by-step visual transfer guides matching the mobile app.
   - Withdrawal requests with status tracking.
5. **Multi-Language Support (i18n)**:
   - Full localization in **English**, **Amharic (አማርኛ)**, **Oromo (Afaan Oromoo)**, and **Tigrinya (ትግርኛ)**.
6. **Web Audio & Haptics**:
   - Web Audio API chimes for game start, ball draws, and win fanfare.
   - Native Telegram haptic feedback on card interactions and claim submission.

---

## Prerequisites

- **Node.js** — `24.x` LTS for local development and Docker builds.
- **Package manager** — `pnpm` `11.25.0`, pinned in `package.json`.
- **Backend Service**: Running instance of `Friends-bingo-backend` (port 4000 by default)

---

## Quickstart & Local Setup

### 1. Install Dependencies

```bash
pnpm install --frozen-lockfile
```

### 2. Environment Configuration

Copy the example environment file:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
# Backend Endpoints
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000

# Public URL of the Mini App (Must be HTTPS for Telegram in-app testing)
NEXTAUTH_URL=http://localhost:3000
```

### 3. Running in Development

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Telegram Bot Configuration

The Telegram Bot webhook and commands are managed from `Friends-bingo-backend`. See the backend README for setup instructions using `npm run telegram:setup`.

---

## Project Structure & Architecture

```text
src/
├── app/                      # Next.js App Router (TMA WebApp shell)
│   ├── (tma)/                # Mini App routes optimized for Telegram viewport
│   │   ├── layout.tsx        # TMA Root Layout (TmaProvider, BottomNav, Header)
│   │   ├── page.tsx          # Main Lobby & Operations
│   │   ├── play/page.tsx     # Live Active Game Screen
│   │   ├── cartelas/page.tsx # Cartela Purchase & Selection Grid
│   │   ├── wallet/           # Wallet, Deposits & Withdrawals
│   │   └── profile/page.tsx  # User Settings & Language
│   └── globals.css           # Styling & CSS variables
├── features/                 # Self-contained domain modules (Clean Architecture)
│   ├── auth/                 # Telegram initData Auth & Phone Linking
│   ├── games/                # Game Operations, Lobby, Called Balls, Winner Dialog
│   ├── cartelas/             # Cartela 5×5 Matrix & Pattern Evaluator
│   ├── claims/               # Bingo Claim Trigger & Status
│   ├── wallet/               # Balances, Deposit Guides & Withdrawals
│   └── profile/              # User Profile & Preferences
├── lib/                      # Platform Utilities & Singletons
│   ├── audio/                # Web Audio sound engine (ball chimes, win fanfare)
│   ├── http/                 # Axios client with bearer token refresh
│   ├── i18n/                 # Localization (EN, AM, OM, TI)
│   ├── socket/               # Socket.IO client (/realtime namespace)
│   └── telegram/             # Telegram WebApp SDK helpers & haptics
└── types/                    # Shared TypeScript interfaces
```

---

## Production Deployment

### 1. Configure the environment

Use Docker Engine with Compose v2 on the VPS. The `friends-bingo-miniapp` project runs one Next.js standalone container and publishes `127.0.0.1:3002` for the host Nginx. Check that port `3002` is available before starting.

Use [`.env.production.example`](.env.production.example) as the reference for two files. Keep both files in the same directory as `compose.prod.yml`. Restrict access to the runtime file, for example with `chmod 600 .env.production.runtime`.

| File | Settings |
|---|---|
| `.env.production.build` | Required `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL`. The API base can include the backend's actual prefix. The socket origin uses HTTPS or WSS and omits the trailing slash, namespace, and transport path. Optional `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_DEFAULT_LOCALE`, and `NEXT_PUBLIC_APP_TIMEZONE` are set here too. |
| `.env.production.runtime` | Required `NEXTAUTH_URL` (the Mini App HTTPS origin) and `NEXTAUTH_SECRET` (a stable secret generated with `openssl rand -base64 32`). Optional `BACKEND_API_URL`, `BFF_DEFAULT_TIMEOUT_MS`, and the Telebirr/Cheki variables are documented in the example. |

Keep production and test builds, backend URLs, and session secrets separate. Public values are baked in at build time. The runtime file is loaded when the container starts. The builder requires access to the package registry and Google Fonts.

### 2. Build and start

```bash
docker compose --env-file .env.production.build -f compose.prod.yml config --quiet
docker compose --env-file .env.production.build -f compose.prod.yml build --pull
docker compose --env-file .env.production.build -f compose.prod.yml up -d --wait
curl --fail --silent --show-error http://127.0.0.1:3002/api/health
```

The health endpoint returns `{"status":"ok"}` without calling the backend. Check container state and recent logs with `docker compose --env-file .env.production.build -f compose.prod.yml ps` and `docker compose --env-file .env.production.build -f compose.prod.yml logs --tail 100 miniapp`.

### 3. Connect Nginx and Telegram

- Point the Mini App hostname at the VPS. Add a dedicated Nginx virtual host with a renewable HTTPS certificate and an HTTP-to-HTTPS redirect. Proxy the app to `http://127.0.0.1:3002` and forward `Host`, `X-Forwarded-Proto`, and `X-Forwarded-For`. Keep the auth, session, and receipt routes out of proxy caches.
- Allow the Mini App origin in the production backend's REST CORS and Socket.IO origin settings. Verify that the backend's Nginx `/socket.io/` location forwards WebSocket upgrades and that its read timeout exceeds the Socket.IO heartbeat window. Point the production bot's Play button to the Mini App HTTPS origin plus `/play` after the endpoint is reachable. The backend continues to own the Telegram webhook.
- The existing backend session-list request carries a refresh token in its query string. Before go-live, on that backend route log only the path or redact the query and exclude it from caching and request tracing that records full URLs. Exclude authentication headers, cookies, and request bodies from logs. A future backend change could accept the refresh token in a dedicated request header while keeping the access token in `Authorization`. Coordinate that contract change before updating the Mini App.

Verify `/api/health` over HTTPS, then launch the app from Telegram to check sign-in, session refresh, real-time gameplay, and Telebirr receipt preview if enabled.

### 4. Update an existing deployment

```bash
git pull --ff-only
docker compose --env-file .env.production.build -f compose.prod.yml build --pull
docker compose --env-file .env.production.build -f compose.prod.yml up -d --wait
curl --fail --silent --show-error http://127.0.0.1:3002/api/health
```

Rebuild after changing public settings. For runtime-only changes, use `docker compose --env-file .env.production.build -f compose.prod.yml up -d --force-recreate --wait`.

---

## Verification & Code Quality

```bash
# Run linting
pnpm lint

# Run strict TypeScript check
pnpm exec tsc --noEmit

# Run the automated tests
pnpm test
```
