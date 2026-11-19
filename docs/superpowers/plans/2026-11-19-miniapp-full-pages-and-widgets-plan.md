# Friends Bingo Telegram Mini App — Full Architecture, Pages & Widgets Implementation Plan

## Goal Description

Analyze the entire **Friends Bingo** ecosystem across the reference Flutter mobile app (`friends-bingo-mobile`), the NestJS authority (`FriendsBingo-backend`), and the Next.js 16 + NextAuth v4 BFF Telegram Mini App (`bingo-game-tg-bot`), and organize the Mini App into a complete, production-grade **Domain-Driven Pages & Widgets Architecture** covering:

1. **Authentication & Session**: Login, Registration (4-digit GeezSMS OTP), Forgot Password, Telegram Seamless Auth + Phone Linking, NextAuth HTTP-only BFF Session, Active Sessions Management, Password Security, Telegram Link/Unlink, and Account Ban Overlay.
2. **Profile & History**: Profile Overview, Avatar Preset Picker, Security & Account Status, Attended Game History (with per-round cartela board drilldown & winning pattern highlight).
3. **Settings & Preferences**: Granular Sound Preferences (master, called ball, game start, winner window, valid bingo, haptics/vibrate), Notification Preferences (push toggle, game alert mode, deposit/withdrawal/system toggles synced with `PATCH /users/me/notification-preferences`), Theme (`light` / `dark` / `system`), Language (`am` / `en` / `om` / `ti`), Auto-Mark & Auto-Bingo feature toggles (`PATCH /users/me/feature-settings`), Cartela Sort Mode (`smart` / `lines` / `manual`), and Terms & Conditions.
4. **Wallet & Payments**: Balance Breakdown (Available Cash, In-Game Hold, Bonus Cartelas, Big Game Tickets, Registration Cashback banner), Smart SMS + Manual Deposit with dynamic `GET /deposits/config` + duplicate ref check + Telebirr/CBE live verification polling, Withdrawal Request with limits & saved payout accounts, Deposit History (`GET /deposits/me`), Withdrawal History (`GET /withdrawals/me`), and Wallet Ledger (`GET /wallet/transactions/me`).
5. **Notifications & Admin Broadcasts**: Notifications Center (page/drawer backed by `GET /notifications/broadcasts` & `DELETE /notifications/broadcasts/:id`), Header unread badge, Realtime Top Broadcast Banner, and Forced Blocking Broadcast Overlay.
6. **Game Lifecycle & Modes**: Full state machine (`noActiveGame` → `registrationOpen` → `preparingGame` → `liveWaitingFirstBall` → `liveCalling` → `checking` → `winnerWindow` → `review / winner reveal` → `next game`), supporting Normal, Bonus (`BONUS` / `BIG_GOTD`), Chain Game (`CHAIN_GAME` multi-round ladder & inter-round pause), and dedicated **Big Game** (`BIG_GAME` countdown, tickets, multi-round history), plus 10-second Cartela Reservation + Confirm/Cancel and Missed-Live Spectator Preview.
7. **Cartelas & Game Rules / Patterns**: Unified Cartela Catalog & Pattern Guide covering all 40+ backend `GameRule` keys (Classic Lines, Corners, Squares, Angles, Half House 4/10 directions, Big Letters `H/L/T/N/Z/M/W`, Crosses, Frames, Diamonds, Mixes, Full House), live pattern progress overlay (`1-away` / `0-away`), custom Dabber colors, and preview modal.
8. **Support & Community**: Real backend Support Hub (`POST /support/messages`, `GET /support/messages/me`, unread reply badge, `GET /games/support-config` dynamic Telegram/phone contacts & Terms, FAQ) and House Champions Leaderboard (`TODAY` / `WEEK` / `ALL_TIME` with personal rank highlight).

> See visual design tokens, generated mockups, and wireframes in [`../../designs/ui-ux-design-system.md`](../../designs/ui-ux-design-system.md).

---

## Cross-Repo Audit Findings (Code vs Mobile vs Backend)

Our read-only audit of `bingo-game-tg-bot`, `friends-bingo-mobile`, and `FriendsBingo-backend` revealed concrete functional mismatches and missing features in the Mini App:

| Area | Current Mini App Gap / Bug | Backend / Mobile Reality |
| :--- | :--- | :--- |
| **Game History API** | `history.api.ts` calls `GET /games/history/attended` (non-existent route). | NestJS `GamesController` exposes `GET /games/my-history` (paginated) and `GET /games/history`. |
| **Support & Feedback** | `support/page.tsx` saves feedback only to `localStorage` (`fb_support_feedback`) with a fake timeout and hardcodes `@FriendsBingoSupport`. | NestJS `SupportController` provides `POST /support/messages`, `GET /support/messages/me`, `GET /support/messages/me/unread-count`, `POST /support/messages/me/mark-seen`, and `GET /games/support-config`. |
| **Notifications** | Only `SystemBroadcastBanner` (ephemeral socket banner) exists; no inbox, unread count, dismiss persistence, or forced broadcast modal. | NestJS `NotificationsController` provides `GET /notifications/broadcasts` and `DELETE /notifications/broadcasts/:id`; Mobile has `AdminMessagesModal`, `ForcedBroadcastOverlay`, and Header bell badge. |
| **Notification & Sound Settings** | Only a single global mute icon exists; no Notification Preferences screen/drawer or granular Sound toggles. | NestJS `PATCH /users/me/notification-preferences` persists `pushEnabled`, `gamePushMode` (`OFF`/`REGISTERED_ONLY`/`ALWAYS`), `depositApprovedEnabled`, `withdrawalApprovedEnabled`, `withdrawalRejectedEnabled`, `systemEnabled`. Mobile has 6 granular sound toggles + vibrate. |
| **Auto-Mark / Auto-Bingo** | `profile/page.tsx` renders `autoMarkGranted` as a static read-only badge and ignores `autoBingo`. | NestJS `GET/PATCH /users/me/feature-settings` lets granted players toggle `autoMarkEnabled` and `autoBingoEnabled` live, plus realtime socket sync. |
| **Profile vs Settings Overlap** | Both `profile/page.tsx` and `more/page.tsx` duplicate avatar card, password modal, language switcher, sound toggle, and logout; **Active Sessions** (`GET /auth/sessions`, `DELETE /auth/sessions/:id`, `POST /auth/sessions/logout-others`) has no UI; **Telegram Link/Unlink** (`POST /auth/telegram/link`, `unlink`) has no UI. | Mobile clearly separates **Profile** (`/profile`: identity, avatar, wallet snapshot, game history link) from **Settings & Menu** (`/settings` / drawer: preferences, security, active sessions, Telegram link, Big Game, history, support, terms, logout). |
| **Wallet & Deposits** | `deposit/page.tsx` hardcodes Telebirr/CBE merchant numbers; `deposits/page.tsx` & `withdrawals/page.tsx` filter `/wallet/transactions/me` instead of dedicated endpoints; no `check-ref` or live verification attempt polling; no Bonus Cartela / Big Game Ticket / Cashback UI. | NestJS `DepositsController` provides `GET /deposits/config`, `POST /deposits/check-ref`, `GET /deposits/me`, `GET /deposits/verification-attempts/active`, `POST /deposits/verification-attempts/:attemptId/check`; `WithdrawalsController` provides `GET /withdrawals/me`; `GamesController` provides `GET /games/registration-cashback-config`. |
| **Game Lifecycle & Modes** | `LiveArenaView` collapses all phases into one view; missing `preparingGame`, `checking`, `winnerWindow` countdown, `review` summary, `noPlayersJoined` calm empty state, 10s Cartela Reservation + Confirm/Cancel, Bonus Cartela payment source, **Chain Game** round ladder & inter-round pause, and **Big Game** dedicated route (`/play/big-game`). | Mobile `LiveGameScreen` implements 11 explicit `LivePresentationPhase` states, `BigGameScreen`, `ChainGameRoundsDialog`, `LiveNextRoundRegistration`, `ReservationSheet`, and `WinnerCartelaDialog` with pattern overlay. |
| **Cartelas & Pattern Rules** | `cartela-pattern-evaluator.ts` supports only 9 basic rules; `cartelas/page.tsx` shows 4 hardcoded sample patterns instead of dynamic game rule previews and rule-detail dialogs. | Mobile `GameRulePatternPreview` + `game_rule_names.json` support 40+ rule keys (with `am`, `en`, `ti`, `om` translations) and interactive multi-variant pattern preview grids. |

---

## User Review Required

- **Profile Edit Scope (`fullName` vs Avatar)**: In `FriendsBingo-backend`, `UsersController` currently exposes `GET /users/me`, `GET/PATCH /users/me/feature-settings`, and `PATCH /users/me/notification-preferences` — there is no `PATCH /users/me` endpoint for editing `fullName` or `phoneNumber` directly (mobile `ProfileScreen` only edits the local avatar preset + security password/sessions). Should the Mini App keep Profile Update scoped to **Avatar customization + Security (Password, Active Sessions, Telegram Link/Unlink)**, or also add `PATCH /users/me` to `FriendsBingo-backend` for editing `fullName`?
- **Bottom Navigation Bar Structure (5 Tabs)**: Keep the 5-tab bar (`Cartelas`, `Play` highlighted center, `Wallet`, `Champions`, `Settings`), while moving **Profile**, **Notifications**, **History**, **Support**, and **Big Game** into sub-routes linked from Header & Settings Hub.

---

## Open Questions

1. **Profile Name Editing**: Should we add `PATCH /users/me` (`fullName`) to `FriendsBingo-backend`, or mirror `friends-bingo-mobile` where `fullName` is immutable after registration and Profile Updates cover Avatar, Password, Sessions, and Telegram Linking?
2. **Big Game & Chain Game Priority**: Should **Big Game** (`/play/big-game`) and **Chain Game** (`chain-rounds`, `interRoundPause`) be delivered in the same implementation wave as the core Normal/Bonus game lifecycle, or split into a dedicated Phase 5 after core pages?
3. **Cartela 10-Second Reservation vs Instant Bulk Register**: Should the Mini App adopt the two-step Reserve + Confirm sheet (`POST /games/sessions/:id/cartelas/:cartelaId/reserve` → `confirm`) for single taps while keeping Bulk Review Bar for multi-selection?

---

## Domain Model & Bounded Contexts

Using Domain-Driven Design, the Mini App is organized into **8 bounded contexts** communicating strictly via typed API modules, NextAuth BFF session state, and the Socket.IO event bus:

```mermaid
flowchart TB
    subgraph Shell["App Shell & Global Realities"]
        Header["Top Header\n(Greeting / Sign-In / Wallet Pill / Bell / Support Unread / Sound / Lang)"]
        Banner["System Broadcast Banner & Forced Overlay"]
        BanGuard["Account Ban Overlay (BLOCKED User Fence)"]
        BottomNav["5-Tab Bottom Navigation"]
    end

    subgraph AuthBC["1. Identity & Session BC"]
        NextAuth["NextAuth v4 HTTP-only Cookie + BFF Proxy"]
        AuthViews["AuthModal (Guest, Login, Register, Forgot Password, Telegram Phone Link)"]
        Security["Security (Change/Set Password, Active Sessions, TG Link/Unlink)"]
    end

    subgraph ProfileBC["2. Player Profile & History BC"]
        ProfilePage["Profile Overview & Avatar Picker"]
        GameHistory["Attended Game History & Round Board Drilldown"]
    end

    subgraph SettingsBC["3. Settings & Preferences BC"]
        SoundPref["Sound & Haptics Preferences"]
        NotifPref["Notification Preferences (Synced to NestJS)"]
        FeaturePref["Auto-Mark & Auto-Bingo Grants/Toggles"]
        DisplayPref["Theme (Light/Dark/System) & Locale (am/en/om/ti) & Sort Mode"]
    end

    subgraph WalletBC["4. Wallet & Payments BC"]
        WalletHome["Wallet Breakdown + Cashback Banner"]
        Deposit["Smart SMS / Manual Deposit + Live Verification Polling"]
        Withdraw["Withdrawal Form + Limits + Saved Accounts"]
        Ledgers["Transactions, Deposits & Withdrawals Ledgers"]
    end

    subgraph NotifyBC["5. Notifications & Support BC"]
        Inbox["Notifications Inbox & Dismiss"]
        SupportHub["Support Tickets, Dynamic Contacts & FAQ"]
    end

    subgraph GameBC["6. Live Game Arena & Modes BC"]
        Lobby["Lobby / Upcoming Slots & Game Modes (Normal, Bonus, Chain, Big Game)"]
        LivePlay["Live Arena (Countdown -> Calling -> Checking -> Winner Window -> Review)"]
        BigGame["Dedicated Big Game Arena"]
    end

    subgraph CartelaBC["7. Cartelas & Rules BC"]
        Catalog["Cartela Picker, 10s Reservation & Bulk Review"]
        Rules["40+ Game Rules & Interactive Pattern Preview"]
        Evaluator["Live Pattern Evaluator & Dabber Themes"]
    end

    subgraph LeaderboardBC["8. House Champions BC"]
        Champions["Period Leaderboard (Today / Week / All Time) + My Rank"]
    end

    Shell --> AuthBC
    Shell --> NotifyBC
    AuthBC --> ProfileBC
    AuthBC --> WalletBC
    GameBC --> CartelaBC
    GameBC --> WalletBC
    SettingsBC --> GameBC
    SettingsBC --> NotifyBC
```

### Canonical Ubiquitous Language

| Canonical Term | Definition & Source |
| :--- | :--- |
| **Game Slot (`GameSlot`)** | Scheduled template/queue entry (`slotNumber`, `entryFee`, `category`, `ruleKey`, `scheduledStartAt`). Can receive next-round registrations before becoming `READY`. |
| **Game Session (`GameSession`)** | Specific playable round instance (`id`, `gameNumber`, `roundNumber`, `status`, `prizePool`, `calledCount`). |
| **Live Presentation Phase** | UI-derived phase: `noActiveGame`, `registrationOpen`, `preparingGame`, `liveWaitingFirstBall`, `liveCalling`, `winnerWindow`, `interRoundPause`, `checking`, `review`, `cancelled`, `noPlayersJoined`. |
| **Cartela** | 5×5 B-I-N-G-O board (`cartelaNumber`, `matrix`, center `FREE` cell at index `12`). |
| **Cartela Reservation** | Temporary 10-second hold (`POST .../reserve`) that can be confirmed (`confirm`) or cancelled (`cancel`) before debiting wallet/bonus. |
| **Payment Source** | `MONEY_WALLET` (cash balance) or `BONUS_CARTELA` (normal games only). |
| **Game Category** | `NORMAL`, `BONUS`, `BIG_GOTD`, `CHAIN_GAME`, `BIG_GAME`. |
| **Auto-Mark / Auto-Bingo** | Admin-granted capabilities (`autoMarkGranted`, `autoBingoGranted`) with player-controlled toggles (`autoMarkEnabled`, `autoBingoEnabled`). |

---

## Complete Pages (Screens) Structure & Route Map

All UI pages live under `src/app/[locale]/...` (`en`, `am`, `om`, `ti`) inside `TmaLayoutClient`.

```mermaid
flowchart LR
    Root["/[locale]"] --> Play["/play (Tab 2 - Default Arena & Lobby)"]
    Play --> PlaySession["/play/[gameId] (Deep-link Session)"]
    Play --> BigGame["/play/big-game (Dedicated Big Game)"]

    Root --> Cartelas["/cartelas (Tab 1 - Rules, Patterns & My Active Cartelas)"]

    Root --> Wallet["/wallet (Tab 3 - Overview & Breakdown)"]
    Wallet --> Deposit["/wallet/deposit"]
    Wallet --> Withdraw["/wallet/withdraw"]
    Wallet --> Tx["/wallet/transactions"]
    Wallet --> DepHist["/wallet/deposits"]
    Wallet --> WdHist["/wallet/withdrawals"]

    Root --> Leaderboard["/leaderboard (Tab 4 - House Champions)"]

    Root --> Settings["/settings (Tab 5 - Hub & Preferences)\n(alias/redirect from /more)"]
    Settings --> Profile["/profile (Identity, Avatar, Stats & Security Links)"]
    Profile --> History["/history (Game History & Board Drilldown)"]
    Profile --> Sessions["/profile/sessions (Active Devices & Revoke)"]
    Settings --> NotifPrefs["/settings/notifications (Push & Category Prefs)"]
    Settings --> SoundPrefs["/settings/sound (Granular Sound & Haptics)"]

    HeaderActions["Header Bell & Support Icons"] --> Notifications["/notifications (Admin Broadcasts Inbox)"]
    HeaderActions --> Support["/support (Contact, Feedback Threads & FAQ)"]
```

### Route Inventory & Access Rules

| Route | Auth Gate | Purpose & Parity Scope |
| :--- | :--- | :--- |
| `/play` | Public (Actions gated) | **Primary Game Arena**: Canonical `operations/current` switcher across all 11 `LivePresentationPhase` states + upcoming `nextSlots` lobby + Big Game promo banner. |
| `/play/[gameId]` | Public (Actions gated) | Deep-linked session arena (for Telegram `startapp=join_<sessionId>` and notification clicks). |
| `/play/big-game` | Protected (Gate card) | **Dedicated Big Game Arena**: Server-clock countdown, ticket balance, registration window, live play host, and multi-round winner history (`GET /games/slots/:slotId/big-game/round-winners`). |
| `/cartelas` | Mixed (Rules public; My Cartelas gated) | **Cartelas & Game Rules Hub**: Searchable catalog of all 40+ backend `GameRule` winning patterns, active Dabber color selector, and player's active round cartelas. |
| `/wallet` | Protected (Gate card) | **Wallet Overview**: Available balance, In-Game Hold, Bonus Cartelas, Big Game Tickets (`WalletBreakdownCard`), Registration Cashback progress banner, quick Deposit/Withdraw CTAs, and links to 3 ledgers. |
| `/wallet/deposit` | Protected (Gate card) | **Deposit Flow**: Dynamic `GET /deposits/config`, merchant copy, Smart SMS + Manual tabs, `POST /deposits/check-ref`, confirmation sheet, and live verification polling. |
| `/wallet/withdraw` | Protected (Gate card) | **Withdraw Flow**: Available balance, provider selector, dynamic limits, saved payout account chips, confirmation modal, and submission. |
| `/wallet/transactions` | Protected (Gate card) | **Wallet Ledger**: Paginated `GET /wallet/transactions/me` with type filters (`ALL`, `DEPOSIT`, `WITHDRAWAL`, `GAME_ENTRY`, `PRIZE_WIN`, `REFUND`). |
| `/wallet/deposits` | Protected (Gate card) | **Deposit History**: Dedicated `GET /deposits/me` paginated list with status chips and reference numbers. |
| `/wallet/withdrawals` | Protected (Gate card) | **Withdrawal History**: Dedicated `GET /withdrawals/me` paginated list with payout account, status, and rejection reason. |
| `/leaderboard` | Public (My Rank if authed) | **House Champions**: Period tabs (`TODAY`, `WEEK`, `ALL_TIME`), podium, ranked list, and personal rank card. |
| `/profile` | Protected (Gate card) | **Player Profile & Security**: Avatar preset picker, identity details, wallet snapshot, Change/Set Password, Telegram Link/Unlink, link to Active Sessions, and link to Game History. |
| `/profile/sessions` | Protected (Gate card) | **Active Sessions**: `GET /auth/sessions`, single-session revoke (`DELETE /auth/sessions/:id`), and "Log Out All Other Devices" (`POST /auth/sessions/logout-others`). |
| `/history` | Protected (Gate card) | **Game History**: Paginated `GET /games/my-history` + `GameHistoryDetailModal` showing called balls and player's 5×5 boards with winning cells highlighted. |
| `/settings` (and `/more` alias) | Mixed | **Settings & App Hub**: Links to Profile, Big Game, Histories, Notification Settings, Sound Settings, Theme, Language, Auto-Mark & Auto-Bingo toggles, Cartela Sort Mode, Dabber Color, Support, Terms, Version, Sign Out/In. |
| `/settings/notifications` | Mixed (Syncs if authed) | **Notification Preferences**: `PATCH /users/me/notification-preferences` (`pushEnabled`, `gamePushMode`, deposit/withdrawal/system toggles). |
| `/settings/sound` | Public (Local pref) | **Sound & Haptics Preferences**: Master + 5 granular sound/vibrate toggles with audio preview test button. |
| `/notifications` | Protected (Gate card) | **Notifications Inbox**: `GET /notifications/broadcasts`, `DELETE /notifications/broadcasts/:id`, severity badges, and realtime updates. |
| `/support` | Mixed (FAQ/Contacts public; Tickets authed) | **Support & Feedback Hub**: `GET /games/support-config`, `POST /support/messages`, `GET /support/messages/me`, `POST /support/messages/me/mark-seen`, and FAQ accordion. |

---

## Proposed Changes (Widgets, Components & Domain Modules)

1. **App Shell & Navigation** (`src/components/shared/*`, `src/features/notifications/components/*`): Update `Header` (Bell + Support unread badges), `BottomNav` (`/settings`), and add `ForcedBroadcastOverlay` + `BroadcastTopBanner`.
2. **Identity, Auth & Security** (`src/app/[locale]/profile/sessions/page.tsx`, `src/features/auth/components/*`): Add `ActiveSessionsList` and `TelegramLinkCard` (`POST /auth/telegram/link`, `unlink`).
3. **Profile & Game History** (`src/app/[locale]/profile/page.tsx`, `src/features/history/*`, `src/app/[locale]/history/page.tsx`): Separate Profile from Settings, fix `/games/my-history` endpoint, and add `GameHistoryDetailModal`.
4. **Settings & Preferences** (`src/features/settings/*`, `src/lib/audio/sound-preferences.ts`, `src/app/[locale]/settings/*`): Add `GET/PATCH /users/me/feature-settings`, `PATCH /users/me/notification-preferences`, granular sound preferences, and `/settings`, `/settings/notifications`, `/settings/sound`.
5. **Wallet & Payments** (`src/features/wallet/*`, `src/app/[locale]/wallet/*`): Wire `/deposits/config`, `/deposits/check-ref`, `/deposits/me`, `/withdrawals/me`, `/deposits/verification-attempts/*`, `/games/registration-cashback-config`, `WalletBreakdownCard`, and realtime socket sync.
6. **Notifications & Support** (`src/features/notifications/*`, `src/features/support/*`, `src/app/[locale]/notifications/page.tsx`, `src/app/[locale]/support/page.tsx`): Wire real backend endpoints replacing `localStorage` stubs.
7. **Game Lifecycle & Cartela Rules** (`src/features/games/*`, `src/features/cartelas/*`, `src/app/[locale]/play/big-game/page.tsx`, `src/app/[locale]/cartelas/page.tsx`): Port `LivePresentationPhase` state machine, 10s reservation, Bonus Cartela source, Chain Game ladder/break, Big Game screen, and all 40+ rule keys + pattern previews.

---

## Verification Plan

### Automated Tests & Static Checks
1. **Unit Tests**:
   - `live-presentation-phase.ts` transitions across all 11 phases.
   - `cartela-pattern-evaluator.ts` across all 40+ rule keys (`1-away`, `0-away`, `FREE` center).
   - `smart-sms-parser.ts` against sample Telebirr & CBE receipts.
2. **Type Check, Lint & Build**:
   - `pnpm exec eslint` (`0` errors on all new/modified files)
   - `pnpm exec tsc --noEmit` (`0` errors)
   - `pnpm run build` (`next build` succeeds across all `[locale]` and `/api/*` routes)

### Manual Verification (Browser / Telegram Mini App)
1. **Auth & Session**: Telegram `initData` sign-in, `needs_phone` → 4-digit SMS OTP linking, login/register/forgot-password, active sessions revoke, sticky logout.
2. **Profile, Settings & Notifications**: Avatar update, password modal, game history drilldown, granular sound & notification preferences persistence, Auto-Mark/Auto-Bingo toggles, Notifications inbox dismiss + badge decrement.
3. **Wallet & Support**: Dynamic `/deposits/config`, duplicate check, Smart SMS deposit + polling, withdrawal confirmation, 3 separate ledgers, real support tickets + unread admin reply badge.
4. **Live Game & Cartelas**: Full cycle from `READY` registration → `PREPARING` → `PLAYING` → `WINNER_WINDOW` → `WinnerDialog` → transition to next round.
