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

- **Node.js**: `20.x` or later
- **Package Manager**: `pnpm` (version 10+)
- **Backend Service**: Running instance of `Friends-bingo-backend` (port 4000 by default)

---

## Quickstart & Local Setup

### 1. Install Dependencies

```bash
pnpm install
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
NEXT_PUBLIC_TMA_URL=http://localhost:3000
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

### 1. Building the Application

```bash
pnpm build
```

### 2. Deploying to Vercel

Deploy the Mini App to Vercel. Ensure the following environment variables are configured in your Vercel project:
- `NEXT_PUBLIC_API_URL` — Backend HTTPS URL
- `NEXT_PUBLIC_SOCKET_URL` — Backend HTTPS URL
- `NEXT_PUBLIC_TMA_URL` — This Mini App's public HTTPS URL

The Telegram Bot webhook is configured separately via `Friends-bingo-backend` using `npm run telegram:setup`.

---

## Verification & Code Quality

```bash
# Run linting
pnpm lint

# Run strict TypeScript check
tsc --noEmit
```
