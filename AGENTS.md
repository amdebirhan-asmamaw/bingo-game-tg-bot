# Friends Bingo — Telegram Bot & Mini App Engineering Rules & Invariants

This repository houses the **Telegram Bot** (powered by GrammY) and the **Telegram Mini App (TMA)** (built on Next.js 16 App Router & React 19) for the Friends Bingo gaming platform.

These rules are strictly enforced for every modification in this repository.

---

## 1. Architectural Foundations & SOLID Principles

Every component, service, and module must adhere to the 5 SOLID design principles:

### S — Single Responsibility Principle (SRP)
- **Bot Handlers** (`src/bot/commands/`): Only parse Telegram commands/callbacks, construct keyboards, and dispatch messages. Never contain direct database or complex game logic.
- **API Clients** (`src/features/<feature>/<feature>.api.ts`): Responsible solely for HTTP transport (`axios` calls to backend `/api/v1`). No UI, React hooks, or TanStack query state.
- **Query Hooks** (`src/features/<feature>/<feature>.queries.ts`): Own TanStack Query keys, cache invalidation, and async query/mutation wiring.
- **Pattern Evaluator** (`src/features/cartelas/cartela-evaluator.ts`): Pure mathematical evaluation of 5x5 Bingo matrix patterns. Zero side effects or React state dependencies.
- **Presentational Components** (`components/`): Render UI based purely on props or localized hooks; delegate business logic to feature hooks.

### O — Open / Closed Principle (OCP)
- **Winning Patterns**: Evaluator supports extensible pattern rules (horizontal lines, vertical lines, diagonals, 4 corners, blackout) without changing the calling game coordinator.
- **Payment Providers**: The wallet interface allows registration of additional Ethiopian banking / payment channels (`TELEBIRR`, `CBE`, `AWASH`, `BOA`) via config strategies without altering existing payment workflows.
- **Bot Middleware**: GrammY commands are registered as composable middleware plugins.

### L — Liskov Substitution Principle (LSP)
- **Audio Service**: `IAudioManager` permits seamless interchange between Web Audio API playback, silent fallback, and native haptic feedback.
- **Storage Service**: Unified key-value interface that works interchangeably across `Telegram.WebApp.CloudStorage`, browser `localStorage`, and in-memory mock during server-side rendering.

### I — Interface Segregation Principle (ISP)
- No component should depend on methods or data it does not use. For example, `CartelaCard` requires only cartela numbers, marked indexes, and an `onMark` callback—never the entire active game session state.
- Socket event listeners subscribe only to targeted events (`game:number_called`, `cartelas:updated`) instead of handling a global monolithic stream.

### D — Dependency Inversion Principle (DIP)
- High-level features depend on abstractions (e.g., `ApiClient`, `SocketService`, `TelegramSdk`) provided via React Context providers (`TmaProvider`, `SocketProvider`), not direct singletons or concrete browser globals.

### Next.js 16 Routing & Proxy Invariant (MANDATORY)
- **No `middleware.ts`**: `middleware.ts` is deprecated in Next.js 16+. Use `src/proxy.ts` exclusively for routing interception and `next-intl` proxy delegation. Never introduce or re-add `src/middleware.ts`.

---

## 2. Directory Structure & File Placement Invariants

```text
src/
├── app/                      # Next.js App Router
│   ├── (tma)/                # Telegram Mini App routes (mobile viewport)
│   │   ├── layout.tsx        # TMA Root Layout (TmaProvider, BottomNav, Header)
│   │   ├── page.tsx          # Main Lobby & Operations
│   │   ├── play/page.tsx     # Live Active Game Screen
│   │   ├── cartelas/page.tsx # Cartela Purchase & Selection Grid
│   │   ├── wallet/           # Wallet, Deposits & Withdrawals
│   │   └── profile/page.tsx  # User Settings & Language
│   ├── api/
│   │   └── bot/route.ts      # GrammY Telegram Webhook endpoint
│   └── globals.css           # Tailwind v4 theme & CSS tokens
├── bot/                      # GrammY Bot Subsystem
│   ├── bot.ts                # Bot instantiation & middleware
│   ├── polling.ts            # Local development runner (pnpm bot:dev)
│   ├── commands/             # Individual command handlers (/start, /play, /wallet)
│   └── keyboards/            # Inline & reply keyboards (WebApp buttons)
├── components/
│   ├── shared/               # Cross-feature UI (BottomNav, CountdownTimer, CurrencyDisplay)
│   └── ui/                   # Primitive UI components (Button, Dialog, Sheet, Card)
├── features/                 # Domain Feature Slices
│   ├── auth/                 # Telegram initData Auth & Phone Linking
│   ├── games/                # Game Operations, Lobby, Called Balls, Winner Dialog
│   ├── cartelas/             # Cartela 5x5 Matrix & Pattern Evaluator
│   ├── claims/               # Bingo Claim Trigger & Status
│   ├── wallet/               # Balances, Deposit Guides & Withdrawals
│   └── profile/              # User Profile & Preferences
├── lib/                      # Platform Utilities & Singletons
│   ├── audio/                # Web Audio sound engine
│   ├── http/                 # Axios client with bearer token refresh
│   ├── i18n/                 # Multi-language dictionary (EN, AM, OM, TI)
│   ├── socket/               # Socket.IO client (/realtime namespace)
│   └── telegram/             # Telegram WebApp SDK helpers & haptics
└── types/                    # Shared TypeScript interfaces
```

**File Placement Rules:**
- Features must NEVER import from sibling private components. Import only via `src/features/<feature>/index.ts`.
- Zero loose files in the root of `src/`.
- No server-only secrets or bot tokens inside client-side components (`NEXT_PUBLIC_` prefix only for public client vars).

---

## 3. Telegram Mini App (TMA) & WebApp Guidelines

1. **Safe Initialization**:
   - Always verify `typeof window !== 'undefined'` and check `window.Telegram?.WebApp` availability before invoking SDK methods.
   - On mount, invoke `WebApp.ready()` and `WebApp.expand()` to maximize vertical game real estate.
2. **Haptic Feedback**:
   - Trigger Telegram haptic feedback (`WebApp.HapticFeedback.impactOccurred('medium')` or `'selectionChanged'`) on key user actions: marking a cartela, submitting a Bingo claim, and pressing quick-buy buttons.
3. **Telegram Header & Background Colors**:
   - Synchronize `WebApp.setHeaderColor()` and `WebApp.setBackgroundColor()` with the application brand colors to avoid jarring white letterboxing.
4. **Native BackButton Handling**:
   - When navigating to child screens (`/play`, `/cartelas`, `/wallet/deposit`), bind the Telegram native Back Button (`WebApp.BackButton.show()` / `onClick()`) to return to the Lobby, and hide it on root screens.

---

## 4. Real-time Socket.IO Rules

- **Namespace**: Connect exclusively to `${NEXT_PUBLIC_SOCKET_URL}/realtime` with JWT Bearer auth.
- **Rooms**: Join session room (`game:join` with `{ sessionId }`) when entering the active game arena, and leave (`game:leave`) when navigating away.
- **Reconnection Resilience**: Listen to `connect`, `disconnect`, and window `visibilitychange`. If the user switches away in Telegram and returns, trigger an immediate state reconciliation via `GET /games/operations/current`.
- **Event Parity**: Respect backend events:
  - `game:number_called`: Append ball, trigger audio announcement, update cartela dabs.
  - `game:status_changed`: Transition live status (`READY` -> `PLAYING` -> `CHECKING` -> `WINNER_WINDOW` -> `FINISHED`).
  - `cartelas:updated`: Update reservation/registered counts.
  - `wallet:updated`: Invalidate wallet query cache.
  - `bingo:claim_resolved`: Display winner dialog or show invalid claim banner.

---

## 5. Audio Policy for Webviews

- Modern mobile browsers restrict audio playback until first interaction.
- Initialize `AudioContext` on the first user touch/click in the app.
- Provide a persistent Mute / Unmute audio toggle in the app header and store the preference in `localStorage`.
- Sound assets live in `/sounds/`:
  - `ball_called.wav`: Drawn ball announcement chime.
  - `game_start.wav`: Countdown completion & round start.
  - `bingo_valid.wav`: Winning celebration fan-fare.
  - `winner_window.wav`: Winner window transition music.

---

## 6. Code Quality & Verification

- Every change must pass:
  1. `pnpm lint` — ESLint rules.
  2. `tsc --noEmit` — Strict TypeScript checking.
  3. Responsive UI check (supports 360px width mobile screens up to desktop).
- No hardcoded Ethiopian bank accounts or API URLs: all must be configured via environment variables or backend app-config endpoints.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
