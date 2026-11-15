# Friends Bingo — Telegram Bot & Mini App (TMA)

The official **Telegram Bot** and **Telegram Mini App (TMA)** for the **Friends Bingo** gaming platform. This project provides a native Telegram player entry point alongside the existing Flutter mobile application, connecting to the central NestJS backend, real-time Socket.IO game engine, and PostgreSQL database.

---

## Architecture Overview

```mermaid
flowchart TD
    User([Telegram User]) -->|Interacts with Bot| Bot[GrammY Bot Subsystem\n/start, /play, /wallet]
    User -->|Opens Mini App| TMA[Next.js 16 + React 19 Mini App\nGame Lobby, Live Arena, Wallet]

    subgraph Telegram_Platform["Telegram Platform"]
        Bot
        TMA
    end

    subgraph Friends_Bingo_Backend["Friends Bingo Backend (NestJS)"]
        AuthService["Auth & Telegram Verification\nPOST /auth/telegram/start"]
        GameEngine["Game Engine & Lifecycle\nAuto-Call, Round Scheduling"]
        WalletService["Wallet & Transactions\nTelebirr, CBE, Awash, BOA"]
        RealtimeGW["Socket.IO Gateway\n/realtime namespace"]
    end

    Bot -->|Deep Links / WebApp Button| TMA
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
- **Backend Service**: Running instance of `Friends-bingo-backend` (port 3000 by default)
- **Telegram Bot Token**: Generated via [@BotFather](https://t.me/BotFather)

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
# Telegram Bot Token from @BotFather
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrSTUvwxYZ
TELEGRAM_BOT_USERNAME=FriendsBingoBot

# Backend Endpoints
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
NEXT_PUBLIC_SOCKET_URL=http://localhost:3000

# Public URL of the Mini App (Must be HTTPS for Telegram in-app testing)
NEXT_PUBLIC_TMA_URL=http://localhost:3000
```

### 3. Running in Development

You can run both the Next.js Mini App and the Telegram Bot concurrently:

```bash
# Terminal 1: Run Next.js Mini App (Web server)
pnpm dev

# Terminal 2: Run Telegram Bot in Long-Polling Mode (Local testing without tunnel)
pnpm bot:dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Configuring Telegram Bot with @BotFather

To connect the bot and set up the Telegram Mini App:

1. Open Telegram and start a chat with [@BotFather](https://t.me/BotFather).
2. Create your bot using `/newbot` and follow the prompts to get your `TELEGRAM_BOT_TOKEN`.
3. Set up the **Menu Button** (launches the Mini App directly from the bot chat):
   - Send `/setmenubutton` to BotFather.
   - Select your bot.
   - Send the HTTPS URL of your Mini App (e.g., `https://your-domain.com` or your `ngrok` URL: `https://xxxx.ngrok-free.app`).
   - Set the button title to: `🎮 Play Bingo`.
4. Configure Bot Commands:
   - Send `/setcommands` to BotFather and enter:
     ```text
     play - Launch Friends Bingo Mini App
     wallet - Check your balance & deposits
     help - Game rules & customer support
     ```
5. *(Optional for local testing)* Start an HTTPS tunnel with ngrok or Cloudflare Tunnel:
   ```bash
   ngrok http 3000
   ```
   Set `NEXT_PUBLIC_TMA_URL` in `.env.local` to the generated HTTPS forwarding URL.

---

## Project Structure & Architecture

```text
src/
├── app/                      # Next.js App Router (TMA WebApp shell & Webhook)
│   ├── (tma)/                # Mini App routes optimized for Telegram viewport
│   │   ├── layout.tsx        # TMA Root Layout (TmaProvider, BottomNav, Header)
│   │   ├── page.tsx          # Main Lobby & Operations
│   │   ├── play/page.tsx     # Live Active Game Screen
│   │   ├── cartelas/page.tsx # Cartela Purchase & Selection Grid
│   │   ├── wallet/           # Wallet, Deposits & Withdrawals
│   │   └── profile/page.tsx  # User Settings & Language
│   ├── api/bot/route.ts      # GrammY Telegram Webhook endpoint (production)
│   └── globals.css           # Styling & CSS variables
├── bot/                      # GrammY Bot Subsystem
│   ├── bot.ts                # Bot instantiation & middleware
│   ├── polling.ts            # Local development runner (pnpm bot:dev)
│   ├── commands/             # Bot command handlers (/start, /play, /wallet)
│   └── keyboards/            # WebApp launch keyboards
├── features/                 # Self-contained domain modules (Clean Architecture)
│   ├── auth/                 # Telegram initData Auth & Phone Linking
│   ├── games/                # Game Operations, Lobby, Called Balls, Winner Dialog
│   ├── cartelas/             # Cartela 5x5 Matrix & Pattern Evaluator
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

### 2. Setting Up Webhook Mode

In production, rather than long-polling, Telegram sends incoming updates via an HTTPS webhook to `https://your-domain.com/api/bot`.

Set the webhook URL with curl or browser:

```bash
curl -F "url=https://your-domain.com/api/bot" -F "secret_token=YOUR_WEBHOOK_SECRET" https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook
```

---

## Verification & Code Quality

```bash
# Run linting
pnpm lint

# Run strict TypeScript check
tsc --noEmit
```
