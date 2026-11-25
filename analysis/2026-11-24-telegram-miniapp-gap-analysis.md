# Friends Bingo — Telegram Mini App vs. Mobile App & Backend Complete Gap Analysis

> **Audit Date:** 2026-11-24  
> **Repositories Audited (Read-Only, Primary Source Verified):**
> - **Backend (Authority — NestJS / Prisma / Socket.IO):** `d:\PROJECTS\bingo\Friends-bingo-backend`
> - **Mobile App (Reference Client — Flutter):** `d:\PROJECTS\bingo\friends-bingo-mobile`
> - **Telegram Mini App (Target Under Audit — Next.js 16 / React 19 / NextAuth v4 BFF):** `d:\PROJECTS\bingo\bingo-game-tg-bot`
>
> **Methodologies Applied:** Systematic Root-Cause Tracing (`/systematic-debugging`), Multi-Repo Code & Security Review (`/code-reviewer`), Read-Only Static Architecture Audit (`/analyze-project`), Domain Model & Ubiquitous Language Verification (`/domain-modeling`), Primary-Source Contract Research (`/research`).

---

## 1. Executive Summary & Platform Parity Scorecard

The Telegram Mini App (`bingo-game-tg-bot`) already implements a clean Next.js 16 App Router + HTTP-only NextAuth BFF shell, all primary navigation routes, admin broadcast overlays, support ticket messaging, Telegram `initData` authentication, and the 35-rule (73-variant) Bingo pattern catalog/evaluator.

However, primary-source verification across all three codebases revealed **17 P0 production-blocking defects** (predominantly REST/WebSocket contract mismatches against NestJS's global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`, response envelope mis-parses, auth/session failures, and two backend bugs affecting Telegram users), **25+ P1 high-impact missing or broken parity features**, widespread **untranslated i18n strings**, and **9 domain terminology contradictions**.

### Domain Readiness Scorecard

| Domain | Status | Critical / Broken Bugs | Missing / Partial vs Mobile & Backend | Key Headline Finding |
|---|---|---|---|---|
| **1. Auth, Sessions, Security & Profile** | 🔴 **At Risk** | 8 | 7 | Forgot Password submit permanently disabled; `POST /auth/telegram/link` always 401s (HMAC mismatch); wrong password/OTP triggers global logout & revokes active session; NextAuth drops all NestJS error messages; `USER_BLOCKED` broken on HTTP. |
| **2. Live Gameplay, Cartelas, Claims, Chain & Big Game** | 🔴 **Broken** | 15 | 18+ | `GET /cartelas?sessionId=` returns HTTP 400; `my-cartelas` crashes `CartelaCard` (`matrix` undefined); `called-numbers`, `big-game/current`, `chain-rounds`, `winner-results` always parse `[]`; valid Bingo claims toast as errors; `WinnerDialog` never opens on `game:finished`; Auto-Bingo can falsely block cartelas. |
| **3. Wallet, Deposits, Withdrawals & Cashback** | 🟠 **Degraded** | 10 | 8 | Verify.ET "Check Again" never calls `POST .../check`; inline form validation errors are unreachable on both Deposit & Withdraw; missing `depositReferenceInvalid` i18n key; cashback config contract mismatched; no cashback celebration overlay or Welcome Bonus banner. |
| **4. Notifications, Broadcasts & Bot Push** | 🟠 **Degraded** | 2 | 4 | Broadcast inbox/banner/forced overlay work well, **but** Backend excludes Telegram-only players from `ALWAYS` broadcast game alerts (queries FCM `pushDevice` only), and top-banner close permanently deletes dismissible broadcasts. |
| **5. Settings, Sound, Support & Home/Hub** | 🟠 **Degraded** | 5 | 8 | Header `SoundToggle` desyncs from `/settings/sound`; 2 unwired sound toggles (`countdown_tick`, `button_tap`); 4× overlapping `winner_window` sound plays; `GET /games/display-config` unused; no `user:feature_settings` global sync; Support works well but lacks offline contact fallback. |
| **6. Game History, Leaderboard & i18n** | 🔴 **Broken** | 7 | 7 | `/leaderboard` 100% broken (uppercase `period` → HTTP 400 + every field name wrong); Header `LanguageSwitcher` bounces users back to TG language; 100% of `messagesFlow` (79 keys) and 38–55% of `walletFlow` are untranslated English in `am/om/ti` + 45+ hardcoded English UI strings. |
| **7. BFF Proxy, Telegram WebApp SDK & Infra** | 🟠 **Degraded** | 6 | 9 | `start_param=join_<id>` causes infinite navigation trap; bot `?startapp=` dropped inside Telegram; BFF lacks upstream timeouts, exposes `auth/verify-otp`, trusts client `x-forwarded-for`, breaks binary `FormData`; missing `safeAreaInset`/`disableVerticalSwipes`/`openLink`/theme change listener; hydration mismatches; zero `error.tsx`. |
| **8. Automated Test Coverage** | 🟡 **Low** | — | 6 suites / 32 tests | Only pure utility unit tests exist; zero tests for BFF, NextAuth, API mappers, Socket sync, or React components. |

```mermaid
flowchart LR
    BE["Friends-bingo-backend\n(NestJS + Prisma + Socket.IO)"]
    MOB["friends-bingo-mobile\n(Flutter Reference — Full Parity)"]
    BFF["bingo-game-tg-bot BFF\n(NextAuth + /api/bff)"]
    TMA["bingo-game-tg-bot Client\n(Next.js 16 + React Query + Socket)"]

    BE <-->|"Strict DTOs & 33 WS Events"| MOB
    BE <-->|"Missing Timeouts / Error Envelope Dropped (C5)\nStale Refresh Retry Bug"| BFF
    BFF <-->|"400s on Cartelas & Leaderboard\nWrong Response Shapes (B1-B9)\nGlobal 401 Logout Bug"| TMA
    BE -.->|"9 Unhandled WS Events\nPayload Field Mismatches (B13)\nGuest game:join WsException"| TMA
```

---

## 2. P0 Critical Production-Blocking Bugs (Root-Cause Analysis)

Every item below breaks a core player journey in production today and was verified directly against backend controllers, DTOs, mappers, and client callers.

### P0-1. Arena Cartela Picker Returns HTTP 400 & Wrong Schema (`GET /cartelas`)
- **Primary Sources:**
  - Backend: `Friends-bingo-backend/src/app.setup.ts:59-68` (`forbidNonWhitelisted: true`), `src/cartelas/dto/get-cartela-catalog-query.dto.ts:17-56` (whitelists only `limit`, `cursor`, `search`, `shuffle`), `src/cartelas/cartelas.service.ts:32-43`, `src/cartelas/cartelas.mapper.ts:3-11` (intentionally omits board matrix `b,i,n,g,o`).
  - TG Mini App: `bingo-game-tg-bot/src/features/cartelas/cartelas.api.ts:17-26`, `src/features/games/components/arena/arena-registration-panel.tsx:57,71-77`, `src/features/cartelas/components/cartela-preview-modal.tsx:23`.
- **Root Cause:** `cartelasApi.getAvailableCartelas(sessionId)` sends `?sessionId=...`, which NestJS `ValidationPipe` immediately rejects with **HTTP 400**. Even without `sessionId`, Backend returns `Array<{ id, number, createdAt }>` (or `{ items, nextCursor, total }` when `limit` is passed), whereas TG expects `{ cartelas: [{ id, cartelaNumber, matrix }] }`. Furthermore, `arena-registration-panel.tsx:57` matches `GameCartela.id` instead of `cartelaId`, and `CartelaPreviewModal` returns `null` because `/cartelas` never returns `matrix` (must call `GET /cartelas/:cartelaId/board` after holding/owning).

### P0-2. Owned Cartelas (`GET /games/sessions/:id/my-cartelas`) Crash Live Arena on Render
- **Primary Sources:**
  - Backend: `src/games/games.select.ts:513-555`, `src/games/games.mapper.ts:456-475` (returns `GameCartela[]` with nested `cartela: { id, number, b, i, n, g, o }`, `cartelaId`, `status`, `isWinner`, `blockReason`, `blockCheckedAt`, `activeNumberWhenBlocked`).
  - TG Mini App: `src/features/cartelas/cartelas.api.ts:10-15`, `cartelas.types.ts:3-10`, `src/features/games/hooks/use-arena-marks.ts:93`, `src/features/cartelas/components/cartela-card.tsx:39`, `src/features/cartelas/cartela-evaluator.ts:105-121`.
- **Root Cause:** Zero response normalization in `cartelas.api.ts`. Client code expects top-level `cartelaNumber` and `matrix: number[][]`, which are `undefined`. Passing `undefined` into `flattenCartelaMatrix(columns)` throws **`TypeError: Cannot read properties of undefined (reading '0')`**, crashing `/play` and `/cartelas` for any player with ≥1 registered cartela.

### P0-3. Called Numbers Snapshot Always Returns `[]` — Reconnect & Mid-Game Join Broken
- **Primary Sources:**
  - Backend: `src/called-numbers/called-numbers.service.ts:466-469` (returns `{ totalCount, calledNumbers: CalledNumberRecord[] }`).
  - TG Mini App: `src/features/games/games.api.ts:104-119`, `src/features/games/live-state-engine.ts:74-95`.
- **Root Cause:** `getCalledNumbers` checks `Array.isArray(data)` or `Array.isArray(data?.items)`, never `data?.calledNumbers`. Every mid-game join, page refresh, `visibilitychange` resume, socket reconnect, or `syncGapDetected` recovery returns `[]` and wipes `calledBalls`.

### P0-4. Registration State Reads Wrong Keys — Taken & Reserved Cartelas Are Invisible
- **Primary Sources:**
  - Backend: `src/games/registration-state.builder.ts:99-129` (returns `registeredCartelasSummary`, `reservedCartelasSummary`, `myCartelaIds`, `maxCartelasPerPlayer`, `remainingFreeCartelas`).
  - TG Mini App: `src/features/games/games.types.ts:124-141`, `src/features/games/components/arena/arena-registration-panel.tsx:58-67`.
- **Root Cause:** TG reads `registrationState?.reservedCartelas` and `registrationState?.registeredCartelas` (both `undefined`), leaving `heldByOthers` permanently empty so players keep tapping already-taken cartelas.

### P0-5. Bingo Claim Response Reads Nonexistent Top-Level `status` — Every Valid Win Toasts as Error
- **Primary Sources:**
  - Backend: `src/bingo-claims/bingo-claims.service.ts:549,1735-1752` (returns `{ claim: { id, claimAttemptId, status, reason, reasonCode, ... }, isWinner, gameStatus, gameCartelaStatus, retryAllowed, winnerWindowEndsAt, completedPatterns, lastCalledNumber }`).
  - Mobile: `lib/src/features/games/claims/domain/bingo_claim_result.dart:126-130` (correctly parses `json['claim']['status']`).
  - TG Mini App: `src/features/claims/claims.types.ts:17-23`, `src/features/claims/components/claim-button.tsx:52-75`, `src/features/games/components/live-arena-view.tsx:182-188`.
- **Root Cause:** `response.status` is always `undefined`. `PENDING`/`CHECKING` polling is unreachable, Auto-Bingo success feedback never runs, and `claim-button.tsx:61` falls straight into the `else` branch firing error haptics and **`toast.error("Invalid Bingo claim")` even on a verified winning claim**.

### P0-6. Auto-Bingo Evaluates Manual Marks (Can Permanently Block Cartelas) & `CartelaCard` Uses Legacy 1-Line Evaluator
- **Primary Sources:**
  - Mobile: `lib/src/features/games/application/controllers/auto_bingo_runtime.dart:50-99` (evaluates strictly against authoritative `calledNumbers`, checks `status == registered` and `isAutomaticRule`, FIFO queues multiple winners).
  - TG Mini App: `src/features/games/components/live-arena-view.tsx:151-192`, `src/features/cartelas/components/cartela-card.tsx:40,52-56`, `src/features/cartelas/cartela-evaluator.ts:56-100`, `src/features/games/components/arena/arena-cartela-list.tsx:59-66`.
- **Root Cause:**
  1. `live-arena-view.tsx` drives Auto-Bingo from client `marks` instead of `calledBalls`. Because `CartelaCard` lets users tap uncalled numbers, tapping uncalled cells while Auto-Bingo is ON triggers an immediate automatic claim on an incomplete pattern — causing Backend to **permanently BLOCK the cartela**. Conversely, if Auto-Bingo is ON and Auto-Mark is OFF, Auto-Bingo never fires.
  2. Does not filter out `BLOCKED`/`WINNER` cartelas, does not check `isAutomaticRule`, and lacks Chain Game Round 2+ new-ball arming (`isChainBingoArmedAfterNewBall`).
  3. `CartelaCard:40` still calls legacy `evaluateCartelaPatterns(markedIndices)` (hardcoded 1-line / 4-corners only!) instead of receiving the 35-rule evaluator result computed in `useArenaMarks`, falsely displaying `"⭐ BINGO READY!"` on Full House / Two Lines / Big Shapes.

### P0-7. Live WebSocket Payload Mismatches Break Winner Reveal, Winner Window Timer & Invalid-Claim UX
- **Primary Sources:**
  - Backend: `src/bingo-claims/bingo-claims.service.ts:306-312,1280-1300,1408-1429,3487-3513`, `src/game-engine/game-engine.service.ts:899-908`, `src/realtime/realtime.service.ts:180-194`.
  - TG Mini App: `src/features/games/hooks/use-arena-socket-sync.ts:147-227`.
- **Root Cause:**
  - `game:finished` (`:203-227`) reads `p.winners` (`winnerName`, `matrix`, `winningIndices`) — Backend emits `winnerResults` (`b,i,n,g,o,completedPatterns,amount,cartelaNumber,phoneNumber,owner,winningBallCellIndex,lastCalledNumber`). **`WinnerDialog` never opens when a game finishes.**
  - `game:winner_window_started` (`:183-189`) reads `p.endsAt`/`p.durationMs` instead of `p.winnerWindowEndsAt` (always defaults to 10s).
  - `game:bingo_checking` (`:147-151`) reads nonexistent `p.claimantName` (always `"Player"`), ignores `cartelaNumber` and `nextAutoCallAt: null`.
  - `game:bingo_valid` (`:153-173`) reads nonexistent `winnerName`, `prizeAmount`, `matrix`, `winningIndices`.
  - `game:bingo_invalid` (`:175-181`) does not check `p.userId === currentUserId`, showing error toasts to **every player in the session room** when someone else submits a false claim, and never marks the owner's cartela `BLOCKED`.

### P0-8. Operations, Big Game, Chain Rounds & Winner Endpoints Parse Wrong Response Shapes
- **Primary Sources:**
  - Backend: `src/games/games.service.ts:3330-3475,4467-4505`, `src/game-engine/chain-round.service.ts:222-232`, `src/games/games.controller.ts:182-240`.
  - TG Mini App: `src/features/games/games.api.ts:64-91,156-196`, `src/features/games/components/chain-round-ladder.tsx:89`, `src/app/[locale]/play/big-game/page.tsx:17,43-59`.
- **Root Cause:**
  - `GET /games/operations/current` returns `{ queue, bigGameLiveElsewhere, bigGameNextRegistration, timestamp }` — TG reads `raw.nextSlots`, `raw.bigGame`, `raw.serverTime` (all `undefined`).
  - `GET /games/big-game/current` returns a single flat session object (`{ id, sessionId, gameSlot, heldWaitingForLiveSlot, ... }`) or `null` — TG checks `Array.isArray(data)` / `data?.slots` / `data?.slot` → **`/play/big-game` permanently renders `"No Scheduled Big Game"`**.
  - `GET /games/sessions/:id/chain-rounds` returns `{ sessionId, rounds, ... }` — TG expects an array → always `[]`; `ChainRoundLadder:89` also reads `res.gameRule?.key` & `res.outcome` instead of `res.gameRuleKey` & `res.state`.
  - `GET /games/sessions/:id/winner-results` returns `{ winnerResults }` — TG reads `data?.winners` → always `[]`.
  - `GET /games/sessions/:id/round-winners` and `GET /games/slots/:slotId/big-game/round-winners` return `{ rounds }` — TG expects arrays → always `[]`.

### P0-9. `LiveArenaView` Ignores `sessionIdProp` for Deep-Linked & Big Game Sessions + Guest `/play/big-game` Triggers False Logout
- **Primary Sources:**
  - TG Mini App: `src/features/games/components/live-arena-view.tsx:67-77`, `src/app/[locale]/play/[gameId]/page.tsx:17`, `src/features/games/games.queries.ts:66-73,106-114`, `src/lib/http/api-client.ts:202-204`.
  - Backend: `src/games/games.controller.ts:150-161` (`GET /games/big-game/current` requires `JwtAuthGuard`).
- **Root Cause:**
  1. `LiveArenaView` never calls `useGameSession(sessionIdProp)` (dead code in `games.queries.ts:66`) and never checks Big Game/checking sessions — entering `/play/<bigGameSessionId>` renders the regular game's metadata while joining the Big Game socket room (corrupt cross-game state).
  2. `useBigGameCurrentQuery()` has no `enabled: isAuthenticated` guard — any guest visiting `/play/big-game` triggers HTTP 401 → `sessionExpiredHandler()` → wipes query cache and toasts `"Session expired. Please sign in again."`.

### P0-10. Leaderboard (`/leaderboard`) Is 100% Non-Functional (HTTP 400 + Every Field Name Wrong)
- **Primary Sources:**
  - Backend: `src/leaderboard/leaderboard-period.util.ts:1-8`, `src/leaderboard/dto/leaderboard-query.dto.ts:13-22`, `src/leaderboard/leaderboard.service.ts:150-162`, `src/leaderboard/leaderboard.mapper.ts:29-48`.
  - TG Mini App: `src/features/leaderboard/leaderboard.api.ts:3-30`, `src/app/[locale]/leaderboard/page.tsx:13-177`.
- **Root Cause:**
  1. TG sends uppercase `period=TODAY|WEEK|ALL_TIME`, while Backend enforces lowercase enum `today|week|last_week|last_30_days|all_time` → **guaranteed HTTP 400**.
  2. Backend returns `{ entries: [{ rank, userId, displayName, cartelaWins, gamesWon }], me: { rank, cartelaWins, gamesWon } | null, labelStart, labelEnd }`. TG reads `data.items`, `entry.playerName`, `entry.totalWins`, `entry.totalPrizeWon.toLocaleString()` (runtime `TypeError` crash if data arrived), and `data.myRank`.
  3. Page ignores `isError`, silently masking the 400 error as `"No Champions Yet"`.

### P0-11. Forgot Password Submit Button Permanently Disabled (Cannot Reset Password)
- **Primary Sources:**
  - Backend: `src/auth/dto/reset-password.dto.ts:24` (`@Matches(/^\d{4}$/)`), `src/sms/providers/geezsms.provider.ts:15` (`GEEZSMS_OTP_LENGTH = 4`).
  - TG Mini App: `src/features/auth/components/views/forgot-password-view.tsx:73,186-188,231`.
- **Root Cause:** `<OtpCodeInput value={otp} length={4} />` caps `otp` at 4 digits, while the submit button on line 231 checks `disabled={isSubmitting || otp.length < 6}`. Password reset is 100% unusable.

### P0-12. `POST /auth/telegram/link` Always Fails with HTTP 401 & Corrupts User Cache
- **Primary Sources:**
  - Backend: `src/auth/auth.service.ts:1108-1111,1161-1164`, `src/auth/telegram-auth.service.ts:46-101` (`verifyTelegramPayload`) vs `:103-171` (`verifyTelegramInitData`), `src/auth/dto/telegram-auth.dto.ts:111-116` (`TelegramLinkDto`).
  - TG Mini App: `src/features/auth/auth.api.ts:228-260`, `src/features/auth/auth.queries.ts:181-201`.
- **Root Cause:**
  1. **Cryptographic mismatch:** `linkTelegramFromInitData` extracts fields + `hash` from Mini App `initData` (`HMAC_SHA256(HMAC_SHA256("WebAppData", botToken), ...)`) and submits them as Login Widget `{ telegram: { ... } }` (`HMAC_SHA256(SHA256(botToken), ...)`). Backend `TelegramLinkDto` does not accept `initData` and verifies via `verifyTelegramPayload` → **always 401**.
  2. **Cache corruption (both link & unlink):** Backend returns `{ message, user }`, but `auth.api.ts:243,258` does not unwrap `.user`, so `auth.queries.ts:186,197` writes `{ message, user }` directly into `authKeys.currentUser()`.

### P0-13. Wrong Password / Wrong OTP Logs User Out Globally + BFF 401 Retry Revokes User's Own Session
- **Primary Sources:**
  - Backend: `src/auth/auth.service.ts:700,726-728,765,867-869` (401 on wrong current password, wrong withdrawal password, wrong OTP; revokes ALL user sessions if `validateRefreshToken` fails on `change-password`/`set-password`).
  - TG Mini App: `src/lib/http/api-client.ts:201-204`, `src/features/auth/auth-context.tsx:61-77`, `src/app/api/bff/[...path]/route.ts:58-90,132-153`.
- **Root Cause:**
  1. **Global 401 logout:** `api-client.ts:202-204` calls `sessionExpiredHandler()` on ANY HTTP 401 from `/api/bff/*`, forcing `signOut()` when a user mistypes `currentPassword`, withdrawal password, or set-password OTP.
  2. **Stale `refreshToken` on BFF 401 retry:** `route.ts:58-90` injects `jwt.refreshToken` into `bodyText`/`targetUrl` *before* the first fetch. On 401, lines 132-148 rotate the refresh token (revoking the old one!) and retry with the **old `bodyText`/`targetUrl` containing the now-revoked token** — causing Backend `change-password`/`set-password` to execute `revokeAllUserRefreshTokens(user.id)` and kill the newly rotated session, `logout-others` to 401, and `GET /auth/sessions` to mark `isCurrent: false` on all rows.

### P0-14. Backend Error Envelopes Silently Swallowed Across Auth Flows & `USER_BLOCKED` Broken
- **Primary Sources:**
  - Backend: `src/common/filters/http-exception.filter.ts:95-107` (`{ success: false, error: { statusCode, error, message, code, details, reason } }`), `src/auth/user-blocked.exception.ts:3-13`, `src/auth/strategies/jwt.strategy.ts:40-42`.
  - TG Mini App: `src/lib/auth/backend-fetch.ts:35-52`, `src/lib/auth/next-auth.ts:106-303`, `src/lib/auth/bff-session.ts:124-129`, `src/app/[locale]/tma-layout-client.tsx:31-74`, `src/features/security/components/account-ban-overlay.tsx:1-44`, plus catch blocks in `register-view.tsx`, `forgot-password-view.tsx`, `phone-link-view.tsx`, `security-password-modal.tsx`.
- **Root Cause:**
  1. `extractBackendErrorMessage()` inspects top-level `record.message` and `typeof record.error === "string"` — never unwrapping `record.error.message`. Every NextAuth provider (`credentials`, `register`, `telegram`, `telegram-complete`) drops real backend errors (duplicate phone, invalid OTP, rate-limit, `USER_BLOCKED`).
  2. Blocked users logging in or hitting `403 USER_BLOCKED` on HTTP/refresh never see `AccountBanOverlay` (they get dropped to guest mode or shown generic login errors). `tma-layout-client.tsx:40` (`currentUser?.status === "BLOCKED"`) is dead because `JwtStrategy` rejects `GET /users/me` with 403 first. On realtime `user:blocked`, the local NextAuth session is never cleared and `AccountBanOverlay` has **no Acknowledge/Sign Out button**, trapping the user.

### P0-15. Wallet Verify.ET "Check Again" Never Polls Verify.ET + Unreachable Inline Validation Errors + Missing i18n Key
- **Primary Sources:**
  - Backend: `src/deposits/deposits.controller.ts:74-99`, `src/deposits/deposits.service.ts:187-208,272-306`.
  - TG Mini App: `src/features/wallet/hooks/use-deposit-flow.ts:208,282-300,414-417,518-524,544`, `src/features/wallet/hooks/use-withdraw-flow.ts:57,137-147`, `src/features/wallet/components/deposit-screen.tsx:209`, `src/features/wallet/components/withdraw-screen.tsx:313`, `src/features/wallet/wallet.api.ts:257-264`, `src/messages/*.json`.
- **Root Cause:**
  1. `use-deposit-flow.ts:544` wires `checkAgain` to `restorePendingAttempt` (`GET /deposits/verification-attempts/active`, which is strictly read-only!) instead of `walletApi.checkVerificationAttempt(attemptId)` (`POST .../check`, defined as dead code at `wallet.api.ts:257`). Pending automatic deposits can never resolve via "Check Again" and stay stuck until 15-minute expiry. *(Note: Mobile shares this same regression at `deposit_status_card.dart:39-41`.)*
  2. Both Deposit and Withdraw disable their submit buttons whenever validation fails, yet only dispatch form errors inside `submit()`/`review()`. Inline validation messages (min/max ETB, exceeds balance, CBE `1000...`, invalid phone) are **completely unreachable**.
  3. `use-deposit-flow.ts:208` returns `{ key: "depositReferenceInvalid" }`, which does not exist in any `src/messages/*.json` locale file (`MISSING_MESSAGE` runtime error).

### P0-16. Telegram Deep-Link `start_param=join_<id>` Causes Infinite Navigation Trap & Bot `?startapp=` Dropped in Production
- **Primary Sources:**
  - Backend: `src/telegram/keyboards/main-menu.keyboard.ts:20`, `src/telegram/telegram-formatting.util.ts:48-70` (appends `?startapp=<param>` to `web_app` button URL).
  - TG Mini App: `src/app/[locale]/tma-layout-client.tsx:77-85`, `src/lib/telegram/tma-provider.tsx:61-92`.
- **Root Cause:**
  1. `tma-layout-client.tsx:77-85` includes `pathname` in `useEffect` deps with no one-shot ref guard. After launching with `join_<id>`, tapping Wallet/Profile/Settings changes `pathname`, re-running `!pathname.includes(...)` and forcibly pushing the user back to `/play/<id>` forever.
  2. Telegram does not populate `initDataUnsafe.start_param` from query params on `web_app` buttons (only `t.me/bot/app?startapp=` direct links). `tma-provider.tsx:61-66` only reads `URLSearchParams.get("startapp")` in the `else` (dev mock) branch, silently dropping bot `/start` params in production Telegram.

### P0-17. Backend Cross-Repo Defects Impacting Telegram Mini App Users
1. **Telegram-only players NEVER receive `ALWAYS` broadcast game alerts** (`Friends-bingo-backend/src/notifications/game-push-notifications.service.ts:22-44,178-204,242-252`): `listBroadcastPushUserIds()` queries `prisma.pushDevice` (`enabled: true`) — FCM mobile tokens only. Telegram Mini App players without an Android FCM row are silently excluded from `REGISTRATION_OPEN`, `BIG_GAME_REGISTRATION_OPEN`, `BIG_GAME_TOMORROW`, and `BIG_GAME_TODAY` bot alerts even when `gamePushMode === 'ALWAYS'`, directly contradicting TG's `NotificationSettingsScreen` copy. (Session-scoped alerts DO reach TG users because `filterSessionPushUserIds` queries `prisma.user` directly.)
2. **Duplicate `@SubscribeMessage('realtime:ping')` on `RealtimeGateway`** (`Friends-bingo-backend/src/realtime/realtime.gateway.ts:172-175` vs `:229-232`): `handleRealtimePing` (`{ ok: true }`) is registered after `handlePing` (`{ ok: true, serverNow }`) on the exact same event name, shadowing `serverNow` clock-sync responses.

---

## 3. Complete Backend REST API Coverage Matrix (58 Player/Public Endpoints + 5 Infra)

| Module | Method & Route | Backend Source | Auth | TG Mini App Status | Mobile Parity | Exact Gap / Defect |
|---|---|---|---|---|---|---|
| **App** | `GET /` | `app.controller.ts:10` | Public | N/A | N/A | Health banner string |
| **AppVersion** | `GET /app-version/android` | `app-version.controller.ts:11` | Public | N/A (Platform) | Used | Android APK force-update only |
| **Auth** | `POST /auth/request-otp` | `auth.controller.ts:56` | Public | Missing (Both) | Unused | Passwordless SMS OTP login unused by both clients |
| **Auth** | `POST /auth/verify-otp` | `auth.controller.ts:66` | Public | Missing / **Security Gap** | Unused | **NOT blocked in BFF `route.ts:32-38`** — leaks raw tokens to browser if hit via `/api/bff/auth/verify-otp` |
| **Auth** | `POST /auth/request-register-otp` | `auth.controller.ts:74` | Public | Implemented (`auth.api.ts:122`) | Used | UI accepts `07...` Safaricom numbers rejected by Backend (`^2519\d{8}$`) |
| **Auth** | `POST /auth/register` | `auth.controller.ts:87` | Public | Broken (`next-auth.ts:148`) | Used | **P0-14** error envelope dropped; missing `platform`/`deviceLabel`/`userAgent`; strips `welcomeBonusDeniedReason`; min pw 8 vs 6 |
| **Auth** | `POST /auth/login` | `auth.controller.ts:94` | Public | Broken (`next-auth.ts:95`) | Used | **P0-14** error envelope dropped; missing device meta; ignores `welcomeBonusCartelasAwarded` |
| **Auth** | `POST /auth/request-password-reset-otp` | `auth.controller.ts:102` | Public | Implemented (`auth.api.ts:158`) | Used | Catch block drops backend error; accepts `07...` |
| **Auth** | `POST /auth/reset-password` | `auth.controller.ts:115` | Public | **Broken** (`forgot-password-view.tsx:231`) | Used | **P0-11** submit button permanently disabled (`otp.length < 6` on 4-digit input) |
| **Auth** | `POST /auth/change-password` | `auth.controller.ts:123` | JWT | **Broken** (`auth.api.ts:181`) | Used | **P0-13** wrong password logs user out; BFF 401 retry sends revoked `refreshToken` → revokes all sessions |
| **Auth** | `POST /auth/request-set-password-otp` | `auth.controller.ts:136` | JWT | Partial (`auth.api.ts:189`) | Used | No resend cooldown timer; catch block swallows errors |
| **Auth** | `POST /auth/set-password` | `auth.controller.ts:154` | JWT | **Broken** (`auth.api.ts:195`) | Used | **P0-13** wrong OTP logs user out; BFF 401 retry revokes all sessions; raw 8-char text input instead of 4-digit OTP; stale modal tab |
| **Auth** | `GET /auth/sessions` | `auth.controller.ts:167` | JWT | Partial (`auth.api.ts:203`) | Used | **P0-13** stale `refreshToken` on 401 retry clears `isCurrent`; missing device meta makes labels generic |
| **Auth** | `DELETE /auth/sessions/:id` | `auth.controller.ts:179` | JWT | Implemented (`auth.api.ts:214`) | Used | OK |
| **Auth** | `POST /auth/sessions/logout-others` | `auth.controller.ts:191` | JWT | Partial (`auth.api.ts:221`) | Used | **P0-13** stale `refreshToken` on 401 retry; expects phantom `revokedCount` |
| **Auth** | `POST /auth/telegram/start` | `auth.controller.ts:207` | Public | Partial (`next-auth.ts:226`) | Used | **P0-14** error envelope dropped; missing device meta; ignores `welcomeBonusCartelasAwarded` |
| **Auth** | `POST /auth/telegram/request-otp` | `auth.controller.ts:215` | Public | Implemented (`auth.api.ts:55`) | Used | Catch block drops error; accepts `07...` |
| **Auth** | `POST /auth/telegram/complete` | `auth.controller.ts:225` | Public | Partial (`next-auth.ts:288`) | Used | **P0-14** error envelope dropped; strips `welcomeBonusDeniedReason`; missing device meta |
| **Auth** | `POST /auth/telegram/link` | `auth.controller.ts:236` | JWT | **Broken** (`auth.api.ts:243`) | Used | **P0-12** always fails 401 (WebApp HMAC vs Login Widget HMAC) + cache corruption |
| **Auth** | `POST /auth/telegram/unlink` | `auth.controller.ts:249` | JWT | **Broken** (`auth.api.ts:258`) | Used | **P0-12** overwrites `User` cache with `{ message, user }`; doesn't refresh NextAuth JWT |
| **Auth** | `GET /auth/telegram/widget` | `auth.controller.ts:259` | Public | N/A (Mobile OAuth) | Used | Dead popup reference in `login-view.tsx:81-88` |
| **Auth** | `GET /auth/telegram/callback` | `auth.controller.ts:274` | Public | N/A (Mobile OAuth) | Used | Redirects to `friendsbingo://` deep link |
| **Auth** | `POST /auth/refresh` | `auth.controller.ts:296` | Public | Partial (`backend-fetch.ts:111`) | Used | Missing device meta; 30d cookie TTL vs 90d backend refresh TTL; no `AbortController` timeout |
| **Auth** | `POST /auth/logout` | `auth.controller.ts:312` | Public | Implemented (`next-auth.ts:410`) | Used | Not blocked in BFF route blocklist (minor) |
| **Users** | `GET /users/me` | `users.controller.ts:17` | JWT | Implemented (`auth.api.ts:175`) | Used | `auth.types.ts` declares phantom fields (`phone`, `username`, `telegramFirstName`, `bonusCartelas`) |
| **Users** | `GET /users/me/feature-settings` | `users.controller.ts:25` | JWT | Implemented (`settings.api.ts:12`) | Used | Realtime sync not mounted globally in app shell |
| **Users** | `PATCH /users/me/feature-settings` | `users.controller.ts:33` | JWT | Implemented (`settings.api.ts:17`) | Used | OK |
| **Users** | `PATCH /users/me/notification-preferences` | `users.controller.ts:45` | JWT | Implemented (`settings.api.ts:27`) | Used | **P0-17** Backend ignores TG-only users for `ALWAYS` broadcast alerts |
| **Cartelas** | `GET /cartelas` | `cartelas.controller.ts:24` | Public | **Broken** (`cartelas.api.ts:20`) | Used | **P0-1** sends forbidden `?sessionId=` (400) + wrong schema + no pagination/search/shuffle |
| **Cartelas** | `GET /cartelas/:cartelaId/board` | `cartelas.controller.ts:34` | JWT | **Missing** | Used | Never called; cartela board preview cannot work |
| **Games** | `GET /games` | `games.controller.ts:40` | Public | Unused | Unused | Superseded by `operations/current` |
| **Games** | `GET /games/time-config` | `games.controller.ts:47` | Public | **Missing** | Used | Never called; hold/winner/finished/debounce timings hardcoded; `serverClock` broken |
| **Games** | `GET /games/registration-cashback-config` | `games.controller.ts:58` | Public | **Broken** (`wallet.api.ts:320`) | Used | Wrong TS type (`tiers` omitted, reads nonexistent `description`); not shown in registration |
| **Games** | `GET /games/display-config` | `games.controller.ts:67` | Public | **Missing** | Used | Never called; ignores `bigGamePromotionCardEnabled` & winner phone display mode |
| **Games** | `GET /games/support-config` | `games.controller.ts:78` | Public | Implemented (`settings.api.ts:35`) | Used | Missing offline fallback in `SupportContactLinks`; abbreviated offline Terms text |
| **Games** | `GET /games/leaderboard/cartela-wins` | `games.controller.ts:89` | OptJWT | **Broken** (`leaderboard.api.ts:26`) | Used | **P0-10** uppercase `period` (400) + all response fields wrong + missing 2 of 5 periods |
| **Games** | `GET /games/current/live` | `games.controller.ts:106` | JWT | N/A (Deprecated) | Unused | Deprecated endpoint |
| **Games** | `GET /games/operations/current` | `games.controller.ts:125` | OptJWT | **Broken** (`games.api.ts:65`) | Used | **P0-8** drops `queue`, `bigGameLiveElsewhere`, `bigGameNextRegistration`, `timestamp` |
| **Games** | `GET /games/big-game/current` | `games.controller.ts:150` | JWT | **Broken** (`games.api.ts:180`) | Used | **P0-8 / P0-9** parses wrong shape (`[]`); missing `enabled: isAuthenticated` causes guest 401 logout |
| **Games** | `GET /games/slots/:id` | `games.controller.ts:163` | Public | **Missing** | Used | Not called |
| **Games** | `GET /games/sessions/:id` | `games.controller.ts:170` | JWT | **Dead/Unused** (`games.api.ts:94`) | Used | **P0-9** `useGameSession` defined but never called in `LiveArenaView` |
| **Games** | `GET /games/sessions/:id/winner-results` | `games.controller.ts:182` | OptJWT | **Broken** (`games.api.ts:171`) | Used | **P0-8** reads `data?.winners` instead of `data?.winnerResults`; unused in live arena; history modal field mismatch |
| **Games** | `GET /games/sessions/:id/round-winners` | `games.controller.ts:202` | OptJWT | **Broken / Unused** (`games.api.ts:164`) | Used | **P0-8** expects array instead of `{ rounds }`; no UI caller |
| **Games** | `GET /games/slots/:slotId/big-game/round-winners` | `games.controller.ts:222` | OptJWT | **Broken / Unused** (`games.api.ts:192`) | Used | **P0-8** expects array instead of `{ rounds }`; no UI caller |
| **Games** | `GET /games/sessions/:id/winner-result` | `games.controller.ts:246` | Public | Unused | Legacy | Superseded by `winner-results` |
| **Games** | `GET /games/sessions/:id/chain-rounds` | `games.controller.ts:257` | Public | **Broken** (`games.api.ts:157`) | Used | **P0-8** expects array instead of `{ rounds }`; `ChainRoundLadder` reads wrong keys |
| **Games** | `GET /games/sessions/:id/called-numbers` | `games.controller.ts:270` | Public | **Broken** (`games.api.ts:105`) | Used | **P0-3** ignores `data.calledNumbers` → always `[]` |
| **Games** | `GET /games/sessions/:id/registration-state` | `games.controller.ts:277` | OptJWT | **Broken** (`games.api.ts:122`) | Used | **P0-4** reads `reservedCartelas`/`registeredCartelas` instead of `*Summary`; omits `?view=slim` |
| **Games** | `POST /games/sessions/:id/register-cartela` | `games.controller.ts:297` | PLAYER | Partial (`cartelas.api.ts:38`) | Used | Allows `BONUS_CARTELA` on `BONUS`/`CHAIN_GAME` (only `NORMAL` allowed on backend) |
| **Games** | `POST /games/slots/:slotId/register-cartela` | `games.controller.ts:315` | PLAYER | **Missing** | Used | Cannot register single cartela for upcoming NEXT slot |
| **Games** | `POST /games/slots/:slotId/register-cartelas-bulk` | `games.controller.ts:333` | PLAYER | Partial/Buggy (`cartelas.api.ts:63`) | Used | Ignores `{ successes, failures }` partial failures; falls back `slotId` to `session.id` (404); caps at 10 instead of 100 |
| **Games** | `POST /games/sessions/:id/reserve-cartelas-bulk` | `games.controller.ts:353` | PLAYER | **Missing** | Used | No bulk reservation or review sheet |
| **Games** | `POST /games/slots/:slotId/reserve-cartelas-bulk` | `games.controller.ts:371` | PLAYER | **Missing** | Used | No slot-level bulk reservation |
| **Games** | `POST /games/sessions/:id/cartelas/:cartelaId/reserve` | `games.controller.ts:391` | PLAYER | Partial (`games.api.ts:133`) | Used | Hardcodes 10s label; doesn't fetch board; doesn't auto-cancel on unmount |
| **Games** | `POST /games/slots/:slotId/cartelas/:cartelaId/reserve` | `games.controller.ts:410` | PLAYER | **Missing** | Used | No pre-session NEXT slot reservation |
| **Games** | `POST /games/reservations/:id/confirm` | `games.controller.ts:429` | PLAYER | Partial (`games.api.ts:141`) | Used | No post-timeout reconciliation |
| **Games** | `POST /games/reservations/:id/cancel` | `games.controller.ts:442` | PLAYER | Implemented (`games.api.ts:149`) | Used | OK |
| **Games** | `POST /games/sessions/:id/bingo` | `games.controller.ts:455` | PLAYER | **Broken** (`claims.api.ts:13`) | Used | **P0-5** reads `response.status` instead of `response.claim.status` |
| **Games** | `GET /games/sessions/:id/bingo-claims/:claimAttemptId` | `games.controller.ts:473` | PLAYER | **Broken** (`claims.api.ts:24`) | Used | **P0-5** unreachable; no durable persistence/polling/escalation |
| **Games** | `GET /games/sessions/:id/my-cartelas` | `games.controller.ts:493` | PLAYER | **Broken** (`cartelas.api.ts:11`) | Used | **P0-2** no normalization (`cartela.{number,b,i,n,g,o}`) → crashes UI |
| **Games** | `GET /games/my-history` | `games.controller.ts:508` | PLAYER | Partial (`history.api.ts:124`) | Used | Drops `roundResults`, `blockReason`, `activeNumberWhenBlocked`, `winningBall*`, `pagination.total`; no error UI |
| **Games** | `GET /games/history` | `games.controller.ts:528` | Public | Unused | Optional | Public finished sessions feed |
| **Wallet** | `GET /wallet/me` | `wallet.controller.ts:16` | JWT | Partial (`wallet.api.ts:185`) | Used | Ignores `isFirstTimePlayer`, `bigGameName`, `totalBalance`, and `isError` on `/wallet` |
| **Wallet** | `GET /wallet/transactions/me` | `wallet.controller.ts:24` | JWT | Partial (`wallet.api.ts:190`) | Used | Overview page mis-signs positive `ADMIN_ADJUSTMENT` & checks nonexistent `"BONUS"` |
| **Deposits** | `POST /deposits` | `deposits.controller.ts:34` | PLAYER | Partial (`wallet.api.ts:227`) | Used | Unreachable inline validation errors; non-dismissible error banner |
| **Deposits** | `POST /deposits/check-ref` | `deposits.controller.ts:45` | PLAYER | Implemented (`wallet.api.ts:219`) | Unused in Mobile UI | TG ahead of Mobile here (450ms debounced pre-check) |
| **Deposits** | `GET /deposits/config` | `deposits.controller.ts:59` | PLAYER | Implemented (`wallet.api.ts:201`) | Used | `telebirr.receiptBaseUrl` ignored by `/api/telebirr-receipt/[ref]` |
| **Deposits** | `GET /deposits/me` | `deposits.controller.ts:65` | PLAYER | Implemented (`wallet.api.ts:286`) | Used | OK |
| **Deposits** | `GET /deposits/verification-attempts/active` | `deposits.controller.ts:74` | PLAYER | Partial (`wallet.api.ts:250`) | Used | Does not restore provider selection; misused by "Check Again" |
| **Deposits** | `POST /deposits/verification-attempts/:attemptId/check` | `deposits.controller.ts:90` | PLAYER | **Dead/Unused** (`wallet.api.ts:258`) | Dead/Unused | **P0-15** never invoked by "Check Again" button |
| **Deposits** | `POST /deposits/verification-attempts/:attemptId/cancel` | `deposits.controller.ts:101` | PLAYER | **Dead/Unused** (`wallet.api.ts:267`) | Missing | Never exposed in `DepositStatusCard` |
| **Deposits** | `POST /deposits/telebirr-lookup-failure` | `deposits.controller.ts:113` | PLAYER | Partial (`wallet.api.ts:276`) | Used | Not called when `/api/telebirr-receipt` throws timeout/502/504 |
| **Withdrawals** | `POST /withdrawals` | `withdrawals.controller.ts:21` | PLAYER | Partial (`wallet.api.ts:305`) | Used | **P0-15** unreachable validation errors; **P0-13** wrong password logs user out |
| **Withdrawals** | `GET /withdrawals/me` | `withdrawals.controller.ts:33` | PLAYER | Partial (`wallet.api.ts:312`) | Used | Hardcoded `page=1, pageSize=50` with no pagination UI; error ignored on `/wallet/withdraw` |
| **Notifications** | `POST /notifications/register-device` | `notifications.controller.ts:36` | JWT | N/A (FCM Mobile) | Used | Bot delivers out-of-app alerts to Telegram |
| **Notifications** | `DELETE /notifications/register-device` | `notifications.controller.ts:51` | JWT | N/A (FCM Mobile) | Used | Bot delivers out-of-app alerts to Telegram |
| **Notifications** | `GET /notifications/broadcasts` | `notifications.controller.ts:69` | JWT | Implemented (`notifications.api.ts:7`) | Used | OK |
| **Notifications** | `DELETE /notifications/broadcasts/:id` | `notifications.controller.ts:77` | JWT | Implemented (`notifications.api.ts:13`) | Used | Top banner `X` calls DELETE instead of hide-only |
| **Support** | `POST /support/messages` | `support.controller.ts:27` | JWT | Implemented (`support.api.ts:8`) | Used | OK |
| **Support** | `GET /support/messages/me` | `support.controller.ts:48` | JWT | Implemented (`support.api.ts:17`) | Used | OK (newest-first + load-more) |
| **Support** | `GET /support/messages/me/unread-count` | `support.controller.ts:36` | JWT | Implemented (`support.api.ts:25`) | Used | OK |
| **Support** | `POST /support/messages/me/mark-seen` | `support.controller.ts:42` | JWT | Implemented (`support.api.ts:30`) | Used | OK |

*(Non-admin infra/webhook endpoints correctly excluded from client: `GET /health`, `GET /metrics`, `POST /sms/geezsms/callback`, `POST /telegram/webhook`, `GET /telegram/health`.)*

---

## 4. Complete Backend Socket.IO Event Coverage Matrix (`/realtime`)

### 4.1 Client → Server Events
| Event | Backend Source | Mobile | TG Mini App | Gap / Defect |
|---|---|---|---|---|
| `game:join` | `realtime.gateway.ts:177` | `emitWithAck` + 3s timeout; skipped for guests | Fire-and-forget `emit`; fires for guests (`socket-service.ts:99`) | Backend throws `WsException('Unauthorized')` for guests; no ACK verification |
| `game:leave` | `realtime.gateway.ts:234` | Skipped for guests | Fires for guests (`socket-service.ts:105`) | Backend throws `WsException('Unauthorized')` for guests |
| `realtime:ping` | `realtime.gateway.ts:172` **&** `:229` | Liveness + clock sync | **Missing** | **P0-17** duplicate backend handler shadows `serverNow`; TG has no socket liveness probe |

### 4.2 Server → Client Events (31 Player-Facing + 2 Admin-Only)
| Event | Backend Emit Scope | TG Subscription | Mobile | Status / Defect |
|---|---|---|---|---|
| `game:number_called` | Session, Public, Admin | `use-arena-socket-sync.ts:122` | Full | Partial — ignores `nextAutoCallAt`, `autoCallEnabled`, `noWinnerGraceEndsAt`, `createdAt` |
| `game:status_changed` | Session, Public, Admin | `games.queries.ts:29`, `use-arena-socket-sync.ts:134` | Full | Partial — misses `winnerWindowEndsAt`/`nextAutoCallAt`/`roundPausedUntil`; double-plays `game_start` & `winner_window` sounds |
| `game:operation_updated` | Session, Public, Admin | `games.queries.ts:30` | Full | Partial — triggers full HTTP refetch on lean `auto_call_changed` events |
| `game:bingo_checking` | Session | `use-arena-socket-sync.ts:147` | Full | **Broken** — reads nonexistent `claimantName`; ignores `cartelaNumber` & `nextAutoCallAt: null` |
| `game:bingo_claimed` | Session, User, Admin | **NONE** | Full | **Missing** — manual-rule pending admin review state unhandled |
| `game:bingo_valid` | Session, User, Admin | `use-arena-socket-sync.ts:153` | Full | **Broken** — reads nonexistent `winnerName`, `prizeAmount`, `matrix`, `winningIndices` |
| `game:bingo_invalid` | Session, User, Admin | `use-arena-socket-sync.ts:175` | Full | **Broken** — toasts every player in room (no `userId` check); never marks cartela `BLOCKED` |
| `game:bingo_claim_failed` | Session, User, Admin | **NONE** | Full | **Missing** — `retryAllowed` & claim attempt failure unhandled |
| `game:winner_window_started` | Session, User, Admin | `use-arena-socket-sync.ts:183` | Full | **Broken** — reads `endsAt`/`durationMs` instead of `winnerWindowEndsAt` |
| `game:winner_window_joined` | Session, User, Admin | **NONE** | Full | **Missing** — multi-winner co-winners joining live not shown |
| `game:finished` | Session, Public, Admin | `use-arena-socket-sync.ts:203` | Full | **Broken** — reads `p.winners` instead of `p.winnerResults` → `WinnerDialog` never opens |
| `game:cancelled` | Session, Public, Admin | **NONE** | Full | **Missing** — cancelled game notice & state reset unhandled |
| `chain:round_started` | Session, Public, Admin | **NONE** | Full | **Missing** — Chain Game next-round transition, rule switch & sound unhandled |
| `chain:round_finished` | Session, Public, Admin | **NONE** | Full | **Missing** — Chain Game round pause, round winners & Bingo lock unhandled |
| `session:updated` | Slot, Public, Admin | `games.queries.ts:31` | Full | Implemented |
| `session:cartelas_updated` | Session, Slot, Public | `use-arena-socket-sync.ts:191` | Full | Partial — ignores batched `changes[]`, `prizeAmount`, `registeredCartelasCount` |
| `session:prize_updated` | Session, Public, Admin | **NONE** | Full | **Missing** — live prize pool updates ignored until next poll |
| `my_cartela:registered` | User | `use-arena-socket-sync.ts:197` | Full | Implemented |
| `slot:created` / `slot:updated` / `slot:status_changed` | Slot, Public, Admin | `games.queries.ts:32-34` | Full | Implemented |
| `slot:entry_fee_updated` | Slot, Public, Admin | **NONE** | Full | **Missing** — admin entry fee edits not reflected |
| `wallet:updated` | User, Admin | `wallet.queries.ts:68` | Full | Partial — `socket-events.ts:84-86` types wrong keys (`holdBalance`, `bonusCartelas`, `tickets`) |
| `wallet:registration_cashback` | User | `wallet.queries.ts:69` | Full | Partial — invalidates cache only; discards payload & shows no celebration UI |
| `deposit:updated` | User, Admin | `wallet.queries.ts:72`, `use-deposit-flow.ts:330` | Full | Partial — no global entity buffer when unmounted |
| `withdrawal:updated` | User, Admin | `wallet.queries.ts:73`, `use-withdraw-flow.ts:110` | Full | Partial — ignores `FAILED`/`REFUNDED` statuses; no global entity buffer |
| `admin:broadcast` / `_remind` / `_removed` | All Clients | `notifications.queries.ts:74-76` | Full | Implemented |
| `support:reply` | User | `support.queries.ts:55` | Full | Implemented |
| `user:feature_settings` | User | `settings.queries.ts:30` | Global | Partial — mounted inside query hook instead of global app shell; no `onReconnect` refresh |
| `user:blocked` | User | `tma-layout-client.tsx:57` | Full | Partial — doesn't clear NextAuth session/cache; overlay has no dismiss/logout button |
| `user:unblocked` | User | `tma-layout-client.tsx:65` | Full | Implemented |
| *(Ghost)* `user:status_changed` | **Not emitted** | `tma-layout-client.tsx:46` | None | Dead legacy listener |

*(Admin-only events `support:new_message` and `support:updated` are defined as unused constants in `socket-events.ts`.)*

---

## 5. Domain-by-Domain Deep Gap Analysis

### Domain 1: Auth, Sessions, Security & Profile
1. **Password Length Validation Contradiction (`Broken/Buggy`):** Backend & Mobile allow 6–72 chars (`auth_validators.dart:14-19`). TG enforces `< 8` in `register-view.tsx:67`, `forgot-password-view.tsx:80`, and `security-password-modal.tsx:38,90`, even while its own placeholders say `"At least 6 characters"`. None enforce `maxLength={72}`.
2. **Phone Validation Accepts `07...` (Safaricom) Rejected by Backend (`Broken/Buggy`):** `src/lib/utils/phone.util.ts:17,29-38` and all 4 auth forms advertise `07XXXXXXXX`, but Backend `otp.service.ts:29` enforces `^2519\d{8}$` (Ethio Telecom only) and rejects `2517...` with HTTP 400.
3. **`SecurityPasswordModal` Stale State & Unthrottled 6-Digit Input (`Broken/Buggy`):** Kept mounted in `settings-view.tsx:660-664` with `useState(hasPassword ? "change" : "set")`, so passwordless Telegram users open on `"change"` and stale inputs persist across re-opens. Shows both tabs regardless of `hasPassword`, uses a raw `maxLength={8}` text box instead of 4-digit `OtpCodeInput`, and has no resend cooldown timer.
4. **Device Metadata Never Sent (`Missing`):** Unlike Mobile (`device_meta.dart`), TG never sends `platform`, `deviceLabel`, or `userAgent` on login, register, telegramStart/Complete, or refresh — nor `deviceId` in Socket.IO handshake auth (`socket-service.ts:49-51`). Active Sessions always show generic `"Telegram / Web Session"`.
5. **Welcome Bonus Denial & Login Bonus Feedback (`Partially Implemented`):** TG strips `welcomeBonusDeniedReason` (`DEVICE_ALREADY_CLAIMED`/`USER_ALREADY_CLAIMED`) in NextAuth, never toasts `welcomeBonusCartelasAwarded` on login/telegramStart, and hardcodes `"🎁 New players get 10 Free Bonus Cartelas!"` in `guest-prompt-view.tsx:99` regardless of `WELCOME_BONUS_ENABLED`.
6. **Auth Modal State Bugs & Dead Code (`Broken/Buggy`):** `auth-modal.tsx` never resets `localMode` when `authModalMode` changes externally; `forgot_password` back button jumps to `guest_prompt` instead of `login`; orphaned `phone-link-modal.tsx` (outdated 6-digit OTP UI) is still exported in `features/auth/index.ts:9`.
7. **NextAuth Cookie & Session Sync (`Partially Implemented`):** Cookie `maxAge` is 30 days (`next-auth.ts:64`) vs Backend's 90-day refresh token TTL (`refresh-token.service.ts:217`). `updateSession()` is called with no payload, leaving JWT `token.user` stale after password/Telegram/preference updates.
8. **Profile & Avatar Parity (`Partially Implemented`):**
   - `settings-view.tsx:69,151` falls back to `AVATAR_PRESETS[0]` (Crown) when the user selects `"Initials"` or is a Guest, ignoring their choice.
   - `EditProfileModal:25` holds stale `selectedAvatarId` when permanently mounted.
   - Only 4 of 10 avatar preset IDs match Mobile; no avatar picker during registration; 1-letter initial instead of 2-letter initials; no logout/pull-to-refresh on `/profile`.
   - *(Note: Neither Backend nor Mobile has `PATCH /users/me`, `DELETE /users/me`, or referral/invite codes.)*

### Domain 2: Live Gameplay, Cartelas, Patterns, Claims, Chain Game, Big Game & Clock Sync
1. **Server Clock & Countdowns (`Broken/Buggy` + `Missing`):** `live-arena-view.tsx:125-127` syncs `serverClock` to `activeSession.updatedAt` (a past DB timestamp!), skewing offset by minutes/hours; meanwhile `WinnerWindowBanner`, `CartelaReservationSheet`, `WinnerDialog`, and `resolveLivePresentationPhase` all use raw `Date.now()` instead of `serverClock.getSyncedNow()`. Missing `GET /games/time-config` and `CountdownTargetTracker` zero-latching.
2. **Durable Claim Recovery & Per-Cartela Outcomes (`Missing`):** No local `claimAttemptId` persistence before POST, no 6s POST timeout → polling fallback (`GET .../bingo-claims/:claimAttemptId`), no escalation banner (`Recheck` + `Copy log`), no per-cartela `BingoClaimButton`, and no `BLOCKED` badge or `BlockedCartelaReasonDialog` (`blockReason`, `reasonCode`, `activeNumberWhenBlocked`).
3. **Winner Proof & Multi-Winner Experience (`Missing`):** `WinnerDialog` lacks backend `completedPatterns` vector overlays, exact `winningBallCellIndex` highlight, admin-configured winner `phoneNumber` display (`HIDDEN`/`MASKED`/`FULL`), winner-window `"Finalizing winners..."` state, cartela outcome chips on the called-ball strip, and `AllRoundsWinnerCards` pager for Chain/Big Game.
4. **Big Game Full Experience (`Missing`):** `/play/big-game` lacks all 7 `BigGamePhase` states (`beforeRegistrationOpens`, `registrationOpen`, `waitingToPlay` with `blockingLiveGame`, `live` with inline `nextRoundRegistration`, `finishedReview`, `cancelled`, `none`), `BigGameSummaryLedger` dismissal persistence, `BigGameLivePromptBanner` gated by `GET /games/display-config` (`bigGamePromotionCardEnabled`), and `BigGameTheme`.
5. **Chain Game Multi-Round Mechanics (`Missing` / `Broken/Buggy`):** No `chain:round_finished`/`chain:round_started` subscriptions, no `roundPausedUntil` latch, no Round 2+ new-ball Bingo arming lock, no forfeited-round recap (`_ChainRoundsRecap`), and **`live-arena-view.tsx:197` calls `resetMarks()` when closing `WinnerDialog`**, wiping marks that must persist across Chain rounds!
6. **Cartela Catalog, Preview & Bulk Registration (`Missing` / `Partially Implemented`):**
   - No catalog pagination (`limit`/`cursor`), number-prefix `search`, or server `shuffle`.
   - No anti-scraping board preview (`GET /cartelas/:cartelaId/board`), no auto-cancel of active reservation on unmount.
   - No bulk reservation (`POST .../reserve-cartelas-bulk`), no `BulkCartelaReviewSheet` with bonus-vs-wallet cost split, no partial `{ successes, failures }` handling or timeout reconciliation, hardcoded max 10 instead of `maxCartelasPerPlayer` / 100, and `slotId` falls back to `session.id` (404) at `arena-registration-panel.tsx:145`.
   - No slot-level registration (`/games/slots/:slotId/...`), no next-round registration while watching live, and no `MissedLiveGamePreview` / `MissedOverlapLifecycle`.
   - `arena-registration-panel.tsx:54` allows `BONUS_CARTELA` on `BONUS` and `CHAIN_GAME` sessions (only `NORMAL` permits `bonusCartelaBalance` per `game-category.util.ts:58-62`).
7. **Multi-Cartela Live UX & Marking (`Missing`):**
   - Manual marks are stored per `(cartelaId, cellIndex)` in ephemeral React state — **wiped on refresh/navigation**, not shared across owned cartelas by number key (`B:5`), and mixed with auto-marks.
   - `oneAwayCellIndices` and `completedPatternCells` are computed in `useArenaMarks` but never passed to `CartelaCard`; no pattern vector overlay; no drag-to-reorder for `"manual"` sort mode; no configurable `maxRemains` (1–4) threshold.
   - No in-arena `GameRuleDetailDialog`, no in-app `LeaveLiveGameDialog` on route navigation, no `GuestSpectatorSection`.
8. **Called-Ball Strip, Fallback Polling & Wake Lock (`Missing`):**
   - No `nextAutoCallAt` / `noWinnerGraceEndsAt` countdown or stale `"Syncing..."` guard on `CalledNumbersStrip`.
   - No staggered catch-up animation (`missedNumberAnimationMs` / `missedNumberStaggerMaxBalls`).
   - No disconnected `called-numbers` fallback polling, no connection status badge, and no manual refresh button in the arena.
   - **Zero Screen Wake Lock (`navigator.wakeLock`)** usage — mobile screens dim and lock mid-round.
9. **Game Categories (`Partially Implemented`):** `games.types.ts:11` uses `"STANDARD"` instead of Backend `"NORMAL"`, completely omits `"BIG_GOTD"`, and lacks category themes/info strips (`BonusGameInfoStrip`, `BigGameInfoStrip`, `ChainGameInfoStrip`) and `remainingFreeCartelas` enforcement.

### Domain 3: Wallet, Deposits, Withdrawals, Transactions & Cashback
1. **Registration Cashback Celebration & Config (`Broken/Buggy` + `Missing`):** `wallet.types.ts:186-193` omits `tiers: [{ minCartelasInSession, rewardEtb }]` and reads nonexistent `description` (hardcoded English fallback in `BalanceCard`). `wallet:registration_cashback` discards its payload instead of showing Mobile's `RegistrationCashbackCelebrationOverlay`.
2. **Welcome Bonus Banner (`Missing`):** `isFirstTimePlayer` is parsed into `WalletInfo` (`wallet.api.ts:71`) but never rendered (`WelcomeBonusBanner` missing).
3. **Cancel Pending Verification Attempt (`Missing`):** `walletApi.cancelVerificationAttempt` (`wallet.api.ts:266`) is dead code; users cannot cancel a stuck Verify.ET attempt from `DepositStatusCard`.
4. **Telebirr Receipt Proxy & Smart Parser Bugs (`Broken/Buggy`):**
   - `smart-deposit-parsers.ts:54` uses literal spaces `!/ D[A-Z][A-Z0-9]{6,18} /` instead of `\b` word boundaries (`looksLikeCbeInput` false-positives near punctuation).
   - `src/app/api/telebirr-receipt/[ref]/route.ts:61` uses `allowTelegramFallback: false` and never applies refreshed session cookies, causing expired JWTs during receipt preview to 401 and log the user out while `telebirr-receipt-preview.ts:31-33` swallows the exception and skips `reportTelebirrLookupFailure`. Also ignores `telebirrConfig.receiptBaseUrl`.
5. **Wallet Overview & Ledger Bugs (`Broken/Buggy`):**
   - `wallet/page.tsx:162-197` checks nonexistent `"BONUS"`, mis-signs positive `ADMIN_ADJUSTMENT` credits as negative, renders raw enum strings, omits `balanceAfter` and `txWithdrawRequestLockedNote`, duplicates `WalletGuestGate` in hardcoded English, and has no refresh button.
   - `BalanceCard` ignores `isError` (silently shows `0 ETB` on failure), never uses `formatMoney()` (2 decimal places), and never displays `totalBalance` when `lockedBalance > 0`.
   - `DepositStatusCard` and `WithdrawStatusCard` lack close (`X`) buttons (permanently trapping `ALREADY_USED` errors) and omit Provider/Amount/Ref summary rows; `VERIFICATION_UNAVAILABLE` hardcodes Telebirr copy even for CBE/Awash/BOA.
   - `WithdrawScreen` ignores `withdrawalsQuery.isError` and omits `"Own number (recommended)"` / `"Starts with 1000..."` helper hints.
   - `WithdrawalHistoryScreen` hardcodes `page=1, pageSize=50` with no pagination UI (items >50 unreachable).
6. **Deposit Guide & Big Game Tickets Tile (`Missing`):**
   - `DepositGuide` (`deposit-sections.tsx:303-338`) shows only 3 plain-text bullets — missing Mobile's Steps/Video tabs, visual screenshot cards with zoomable modal, and embedded YouTube player.
   - Tickets tile (`balance-card.tsx:57-65`) drops `bigGameName` and does not link to `/play/big-game`.
7. **Global Wallet Entity Realtime Buffer (`Missing`):** No app-wide cache for `deposit:updated`/`withdrawal:updated` while unmounted, no `wallet:updated` fallback poll while deposit is pending, and `useWithdrawFlow:114-120` ignores `FAILED`/`REFUNDED` socket events.

### Domain 4: Notifications, Broadcasts & Telegram Bot Push
1. **Broadcasts Implemented With Minor Divergence (`Partially Implemented`):** TG properly implements `GET/DELETE /notifications/broadcasts`, socket events (`admin:broadcast`, `_remind`, `_removed`), bell badge, `BroadcastTopBanner`, `ForcedBroadcastOverlay`, and `/notifications`. However, clicking `X` on `BroadcastTopBanner` (`broadcast-top-banner.tsx:55-66`) permanently deletes `DISMISSIBLE` broadcasts (`DELETE /notifications/broadcasts/:id`) instead of Mobile's local hide-only behavior.
2. **Telegram Bot Notification Localization & Deep Links (`Partially Implemented`):** `TelegramNotifierService` (`telegram-notifier.service.ts:13,78-80`) hardcodes English `'🎮 Open Friends Bingo'` and unlocalized paths, and `/start` / `/play` bot commands only localize `en`/`am` (ignoring `om`/`ti`). Push route `/wallet/deposit` maps to `/wallet/deposits` in `telegram-deeplink.util.ts:10-11` vs `/wallet/deposit` in Mobile `push_route_resolver.dart:40-42`.

### Domain 5: Settings, Sound/Audio, Support & Home/Hub
1. **Sound Engine & Toggle Bugs (`Broken/Buggy` + `Partially Implemented`):**
   - Header `SoundToggle` (`sound-toggle.tsx:7`) uses local `useState` without subscribing to `sound-preferences.ts`, permanently desyncing from `/settings/sound` master toggle in the same tab.
   - `countdownTick` and `buttonTap` toggles + previews on `/settings/sound` are completely dead (0 non-preview call sites across `src/`).
   - Zero `document.visibilityState` guard and zero event deduplication → **`game_start` double-plays** (2 overlapping triggers) and **`winner_window` plays up to 4×** (`use-arena-socket-sync.ts:141,171,188` + `winner-dialog.tsx:62`).
   - Merges `winnerWindow` and `validBingo` under one `bingoFanfare` toggle (Mobile separates them) and plays no sound on `chain:round_started`.
   - TG's Web Speech `voiceAnnouncerEnabled` never sets `utterance.lang` and never calls `speechSynthesis.cancel()` on rapid ball calls.
2. **Settings & App Shell Gaps (`Partially Implemented` / `Missing`):**
   - `user:feature_settings` socket listener is inside `useFeatureSettingsQuery()` instead of global `TmaLayoutClient` (duplicate listeners + no `onReconnect` refresh + misses updates on other tabs).
   - Cartela sort settings (`settings-view.tsx:288-307`) only show `"smart" | "lines"` (omitting `"manual"` present in `ArenaCartelaList` and Mobile's `maxRemains` 1–4 selector).
   - No `FirstLaunchPreferencesScreen` (theme/language onboarding); redundant `/more` vs `/settings` route; abbreviated 3-point offline Terms fallback instead of canonical 7-point `DEFAULT_SUPPORT_TERMS_BODY`.
   - No Home/Dashboard hub (`/` immediately redirects to `/play`), burying Leaderboard inside Settings; no Header Master Refresh button; no Big Game quick-status/ticket widget in Settings.
3. **Support Gaps (`Partially Implemented`):** Full backend ticket creation, pagination, unread badge, `support:reply` realtime sync, and FAQ accordion work well, **but** `SupportContactLinks` (`support-contact-links.tsx:28`) returns `null` when `/games/support-config` fails/loads (leaving blank headers in `SupportScreen` and `ForcedBroadcastOverlay` instead of Mobile's fallback contacts), and message thread renders newest-first instead of chat-style oldest-to-newest.

### Domain 6: Game History, Leaderboard & Localization (i18n)
1. **Game History (`/history`) Gaps (`Broken/Buggy` + `Missing`):**
   - `history.api.ts:56-118` drops Chain Game `roundResults`, `blockReason`/`blockCheckedAt`/`activeNumberWhenBlocked`, `winningBallNumber`/`winningBallLetter`, and `pagination.total` (doesn't map `totalItems`).
   - `history.api.ts:45,53` & `game-history-detail-modal.tsx:181,208` check `w.owner === "ME"` / `p.cellIndices` instead of backend `isMine` / `cellIndexes`, and read `raw.gameSlot?.gameRule?.name` instead of `raw.gameRule?.name` + `getLocalizedRuleName()`.
   - Missing personal `"Your winnings"` payout sum, missing "View Winner Cartela" modal for other players' winning boards, and `/history/page.tsx:20` ignores `isError` (falsely showing `"No Games Played Yet"`).
2. **Leaderboard (`/leaderboard`) Gaps (`Broken/Buggy` + `Missing`):** Beyond **P0-10**, missing 2 of 5 periods (`last_week`, `last_30_days`), defaults to `TODAY` instead of `WEEK`, ignores `labelStart`/`labelEnd` date range, has a podium grid layout bug when rank 2 is absent (`leaderboard/page.tsx:74-128`), and leaves an unused `router` variable.
3. **Localization (i18n) Severe Gaps (`Broken/Buggy`):**
   - **Header `LanguageSwitcher` bounce bug:** `language-switcher.tsx:34-40` omits `localStorage.setItem("fb_locale_selected", localeCode)`, so `tma-layout-client.tsx:88-100` immediately reverts first-time locale switches back to `tgUser.language_code`.
   - **Default locale mismatch:** `app-config.ts:5` sets `"am"`, `i18n/routing.ts:5` sets `"en"` (Mobile defaults to `"am"`).
   - **Massive untranslated locale files:** All 4 JSON files have 342 keys (vs Mobile's 802 ARB keys), **but 100% of `messagesFlow` (79/79 keys) in `am.json`, `om.json`, `ti.json` are untranslated English**, and **65/170 (`am`/`ti`) to 94/170 (`om`) keys in `walletFlow` are untranslated English**! (`game-rule-catalog.ts` `om` names are also English, matching Mobile.)
   - **45+ hardcoded English UI strings bypassing `useTranslations`:** Entire `leaderboard/page.tsx` and `game-history-detail-modal.tsx` have **0** `useTranslations` calls, plus extensive hardcoded strings across `history/page.tsx`, `settings/sound/page.tsx`, `settings-view.tsx`, `tma-layout-client.tsx`, `play/big-game/page.tsx`, `cartelas/page.tsx`, `live-arena-view.tsx`, `wallet/page.tsx`, `balance-card.tsx`, `profile/page.tsx`, `auth/*`, and `sound-toggle.tsx`.

### Domain 7: BFF Proxy, Security, Telegram WebApp SDK, Hydration & Error Handling
1. **BFF Proxy & Security Hardening (`Broken/Buggy` + `Missing`):**
   - **Zero `AbortController` timeouts** on any server-side `fetch()` in `route.ts`, `backend-fetch.ts`, `bff-session.ts`, `next-auth.ts` (hanging sockets risk).
   - **Hardcoded fallback `NEXTAUTH_SECRET`** (`next-auth.ts:25-32`) runs even in `NODE_ENV === "production"` instead of failing closed.
   - **`?mock_tg=true` active in production** (`tma-provider.tsx:74-93`).
   - **Missing BFF blocklist entries:** `auth/verify-otp` (leaks raw tokens to browser) and `admin/*`, `metrics`, `telegram/*`, `sms/*`.
   - **Header gaps:** Blindly forwards client `x-forwarded-for` (rate-limit spoofing risk); drops `Retry-After`, `X-RateLimit-*`, `X-Request-Id` response headers.
   - **Binary `FormData` corruption:** `route.ts:67` reads all request bodies via `req.text()`.
   - **Default backend URL port mismatch:** Defaults to `:4000` (`backend-fetch.ts:7`, `app-config.ts:7`) while NestJS defaults to `:3002` (`main.ts:23`).
   - **Missing Next.js security headers:** No `X-Content-Type-Options`, `Referrer-Policy`, or `CSP frame-ancestors`.
2. **Telegram WebApp SDK Gaps (`Missing` / `Partially Implemented`):**
   - `bottom-nav.tsx:41` uses **undefined CSS class `pb-safe`**; zero usage of `--tg-viewport-stable-height`, `safeAreaInset`, `contentSafeAreaInset` (iOS notch & mobile keyboard layout issues).
   - **`disableVerticalSwipes()` never called** — swiping down while dabbing can collapse/close the Mini App on mobile Telegram.
   - **`ThemeProvider` (`theme-provider.tsx:45-56`) never subscribes to `webApp.onEvent("themeChanged")`** or `matchMedia("change")` and never calls `setBottomBarColor()`.
   - **`webApp.openLink()` never used** for external links (YouTube guides, Telebirr receipts).
   - **`BackButton` unmount race:** Nested modals/views calling `useTelegramBackButton` unconditionally call `BackButton.hide()` on unmount, hiding a parent subpage's back button.
   - No Share/Invite flow (`switchInlineQuery` / `t.me/share/url`).
3. **SSR Hydration, Error Boundaries & Cache Hygiene (`Broken/Buggy`):**
   - **4 hydration mismatch risks** reading `localStorage`/`window` synchronously during initial render: `sound-toggle.tsx:7`, `cartelas/page.tsx:46`, `settings-view.tsx:68`, `telegram-link-card.tsx:19`.
   - **Zero route-level `error.tsx` boundaries** under `src/app/[locale]/`; `src/app/global-error.tsx` does not import `./globals.css` (Tailwind classes unstyled on root crash).
   - `auth.queries.ts` does not invalidate `["notifications"]`, `["support"]`, or `["settings"]` on sign-in/account switch.
4. **Static Code Hygiene (Strengths Confirmed):** `0` `TODO`/`FIXME` comments, `0` stubbed `onClick={() => {}}` handlers, `0` `console.log`, `0` broken internal `<Link>` routes, only 3 `any` occurrences (confined to `components/ui/phone-input.tsx`).

### Domain 8: Test Coverage Gaps
Only 6 pure-utility unit test files (**32 tests total**) exist in `bingo-game-tg-bot/src/__tests__/`. There is **0% automated coverage** for:
- BFF proxy (`/api/bff/[...path]`), `bff-session.ts`, `backend-fetch.ts`, `next-auth.ts`
- All API contract normalizers (`cartelas.api.ts`, `games.api.ts`, `claims.api.ts`, `leaderboard.api.ts`, `history.api.ts`, `auth.api.ts`, `wallet.api.ts`)
- Socket.IO client & arena sync (`socket-service.ts`, `use-arena-socket-sync.ts`)
- Telegram SDK provider & deep-link routing (`tma-provider.tsx`, `tma-layout-client.tsx`)
- React component / integration flows (Forgot Password, Deposit/Withdraw validation, CartelaCard)

---

## 6. Domain Model & Ubiquitous Language Mismatches (`/domain-modeling`)

Primary-source comparison surfaced **9 active domain terminology & schema contradictions** that directly cause bugs and user confusion:

| Canonical Concept (Backend Authority) | Backend Schema / Term | Mobile Term | TG Mini App Term / Code | Conflict & Required Alignment |
|---|---|---|---|---|
| **Pending Withdrawal Hold** | `Wallet.lockedBalance` (`prisma/schema.prisma:325`, `withdrawals.service.ts:99`) | `"Freez Balance"` (typo) | `"In-Game Hold"` (`/profile`), `"On Hold"` (`/wallet`), `"Locked balance"` (`/withdraw`); WS type uses `holdBalance` | **Factually wrong in TG:** `lockedBalance` holds *pending withdrawals*, never in-game holds. Standardize to **`Locked Balance` (Withdrawal Hold)** and `lockedBalance`. |
| **Normal Game Category** | `GameCategory.NORMAL` (`game-category.util.ts:5`) | `GameCategory.normal` | `"STANDARD"` (`games.types.ts:11`) | Enum mismatch breaks `NORMAL`-only `BONUS_CARTELA` eligibility check. Standardize to **`NORMAL`**. |
| **Big Game of the Day** | `GameCategory.BIG_GOTD` | Supported (`GameCategory.bigGotd`) | **Omitted** from `GameCategory` union | Add **`BIG_GOTD`** to TG types, themes, and eligibility rules. |
| **Bonus Cartela Balance** | `Wallet.bonusCartelaBalance` | `bonusCartelaBalance` | `bonusCartelas` (`wallet.types.ts:35`, `auth.types.ts:4`, `socket-events.ts:85`) | Rename/normalize consistently at the API & WS boundary (`bonusCartelaBalance`). |
| **Big Game Tickets** | `bigGameTicketBalance`, `bigGameName`, `bigGameTicketSlotId` | `"Big Tickets ({eventName})"` | `"Tickets"` (`balance-card.tsx:60`), WS type uses `tickets` | Preserve **"Big Game Tickets"** + `bigGameName` and map exact backend field names. |
| **Registration Cashback** | Credits **ETB cash** (`rewardEtb`) to `wallet.balance` (`registration-cashback.service.ts:192`) | `"Cartela cashback"` (ETB) | `supportFaq4A` says *"grant free cartelas"*; type has `rewardBonusCartelas` | **Factually wrong in TG:** Cashback pays **ETB cash** based on `tiers[].minCartelasInSession` → `rewardEtb`. |
| **Admin Broadcasts** | `/notifications/broadcasts` (`AdminBroadcast`) | `features/messages` (`"Messages"`) | `/notifications`, `AnnouncementsScreen`, aria `"Announcements"`, title `"Messages"` | Pick one canonical player-facing label (**`Announcements`** or **`Messages`**) across route, header, and screen. |
| **Player Support / Feedback** | `/support/messages` (`PlayerSupportCategory`: `FEEDBACK\|COMPLAINT\|ADVICE\|OTHER`) | `"Feedback"` / `"My Feedback"` | Mixes `"Support"`, `"Support Messages"`, `"Contact Official Support"`, `"Feedback"` | Unify as **`Support & Feedback`** consistently across header, settings, and screen. |
| **Deposit Entry Mode vs Approval Mode** | `DepositApprovalMode`: `MANUAL\|AUTOMATIC\|LOCAL_WITH_FALLBACK` | Tab: `regular` vs `smart` | `DepositMode = "smart" \| "manual"` | Collides with backend `approvalMode: "manual"`. Rename UI entry tab to **`regular` vs `smart`** (mirroring Mobile). |

### Candidate Architectural Decisions (ADRs to Confirm Before Fixing)
1. **ADR-001 — Mini App `POST /auth/telegram/link` Auth Proof:** Should Backend extend `TelegramLinkDto` to accept `initData?: string` (verified via `verifyTelegramInitData`, mirroring `POST /auth/telegram/start`) so in-app linking works cryptographically inside Telegram Mini App? *(Recommended: Yes — only cryptographically valid path inside Telegram WebView.)*
2. **ADR-002 — Broadcast Game Push Audience for Telegram-Only Users:** Should Backend `GamePushNotificationsService.listBroadcastPushUserIds()` union `prisma.pushDevice (enabled: true)` with `prisma.user (telegramId != null, telegramNotificationsBlockedAt == null, gamePushMode == ALWAYS)` so Telegram-only players actually receive `ALWAYS` game alerts? *(Recommended: Yes.)*
3. **ADR-003 — `BroadcastTopBanner` Close Button Semantics:** Should closing the top broadcast banner hide it locally (matching Mobile, keeping it unread in the inbox) or permanently call `DELETE /notifications/broadcasts/:id` (current TG behavior)?

---

## 7. Prioritized Remediation Roadmap

### Wave 0 — P0 Production Unblockers (Restore Core Play, Auth, Wallet & Leaderboard)
1. **Gameplay API & WS Contract Repair (`bingo-game-tg-bot`):**
   - Fix `GET /cartelas` (remove `sessionId`, parse `Array<{ id, number }>` / `{ items, nextCursor, total }`, wire `GET /cartelas/:cartelaId/board` for preview).
   - Normalize `GET /games/sessions/:id/my-cartelas` (`cartela.{number,b,i,n,g,o}`, `cartelaId`, `status`, `blockReason`, `activeNumberWhenBlocked`).
   - Fix `GET /games/sessions/:id/called-numbers` (`data.calledNumbers`), `registration-state` (`*Summary` keys + `?view=slim`), `operations/current` (`queue`, `bigGameLiveElsewhere`, `bigGameNextRegistration`, `timestamp`), `big-game/current` (flat object), `chain-rounds` (`data.rounds` + `gameRuleKey`/`state`), `winner-results` (`data.winnerResults`), `round-winners` (`data.rounds`).
   - Fix `POST /games/sessions/:id/bingo` response parsing (`response.claim.status`).
   - Fix `use-arena-socket-sync.ts` payload parsers (`game:finished` `winnerResults`, `game:winner_window_started` `winnerWindowEndsAt`, `game:bingo_checking`, `game:bingo_valid`, `game:bingo_invalid` owner-only filter) and guard guest sockets against `game:join`/`game:leave`.
   - Fix `LiveArenaView` to call `useGameSession(sessionIdProp)` + `operations.bigGame`, add `enabled: isAuthenticated` to `useBigGameCurrentQuery`, pass 35-rule evaluation to `CartelaCard`, and drive Auto-Bingo strictly from authoritative `calledBalls` + `REGISTERED` + `isAutomaticRule`.
2. **Auth, BFF & Deep-Link Repair (`bingo-game-tg-bot` + small `Friends-bingo-backend` additions):**
   - Fix `forgot-password-view.tsx:231` (`otp.length < 4`), password min length (`6`–`72`), and phone validation (`09...` only).
   - Fix `extractBackendErrorMessage` in `backend-fetch.ts` to unwrap `{ error: { message, code, reason } }`, propagate `USER_BLOCKED` across HTTP/NextAuth/realtime, and add Acknowledge/Sign Out to `AccountBanOverlay`.
   - Scope global 401 logout so business-error 401s (wrong password/OTP) do NOT sign users out; re-inject the newly rotated `refreshToken` on BFF 401 retries; block `auth/verify-otp` & `admin/*` in BFF; fail closed on missing `NEXTAUTH_SECRET` in prod; gate `?mock_tg=true` to non-production.
   - Extend Backend `TelegramLinkDto` + `AuthService.linkTelegram()` to accept `initData`, and fix TG `auth.api.ts` `.user` unwrapping for link/unlink.
   - Fix `start_param=join_<id>` one-shot ref guard in `tma-layout-client.tsx` and read `?startapp=` URL query param inside Telegram in `tma-provider.tsx`.
3. **Wallet, Leaderboard & Notification Push Repair:**
   - Wire Deposit "Check Again" to `POST /deposits/verification-attempts/:attemptId/check`, expose Cancel Attempt, fix unreachable Deposit/Withdraw inline validation errors, add missing `depositReferenceInvalid` i18n key, fix `RegistrationCashbackConfig` `tiers` parsing, and fix `/api/telebirr-receipt/[ref]` auth/cookie refresh + `looksLikeCbeInput` regex.
   - Fix `/leaderboard` period enum (lowercase + 5 periods), response schema (`entries`, `displayName`, `cartelaWins`, `gamesWon`, `me`), error UI, and podium grid placeholder.
   - Fix `LanguageSwitcher` to persist `fb_locale_selected`.
   - **Backend fixes:** Include Telegram-linked `ALWAYS` users in `GamePushNotificationsService.listBroadcastPushUserIds()`; remove duplicate `@SubscribeMessage('realtime:ping')` (`realtime.gateway.ts:229`).

### Wave 1 — P1 Gameplay Reliability, Big Game, Chain Game & Security Hardening
- Consume `GET /games/time-config` and `GET /games/display-config`; fix `ServerClockManager` (sync from `serverNow`/`timestamp`, never `updatedAt`, wire into all countdowns).
- Subscribe to the 9 missing WebSocket events (`chain:round_started`, `chain:round_finished`, `game:cancelled`, `game:winner_window_joined`, `game:bingo_claimed`, `game:bingo_claim_failed`, `session:prize_updated`, `slot:entry_fee_updated`, `realtime:ping`).
- Implement durable Bingo claim recovery (`claimAttemptId` persistence, timeout polling, escalation UI), per-cartela Claim button + `BLOCKED`/`WINNER` badges & `BlockedCartelaReasonDialog`, and stop `WinnerDialog` close from wiping Chain Game marks.
- Build full `BigGameScreen` 7-phase state machine + `BigGameSummaryLedger` + `BigGameLivePromptBanner`, plus Chain Game Round 2+ Bingo arming & round-winners recap.
- Add BFF `AbortController` timeouts, `Retry-After`/`X-Request-Id` forwarding, safe `x-forwarded-for`, `FormData` streaming, route-level `error.tsx`, and fix all 4 hydration mismatches.
- Mount `user:feature_settings` realtime sync globally in `TmaLayoutClient` with `onReconnect` refresh.

### Wave 2 — P2 Full Mobile Parity, i18n Completion, SDK Polish & Contract Tests
- **Cartela & Arena UX:** Catalog pagination/search/shuffle, bulk reservation + `BulkCartelaReviewSheet` with partial-failure recovery, next-round registration & `MissedLiveGamePreview`, cross-cartela `B:5` mark sharing + localStorage persistence, pattern vector overlay + 1-away cell pulsing, in-arena rule detail modal, `nextAutoCallAt` countdown strip, disconnected `called-numbers` polling, and `navigator.wakeLock`.
- **Wallet, History & Settings UX:** `RegistrationCashbackCelebrationOverlay`, `WelcomeBonusBanner`, `formatMoney()` 2-decimal consistency + `totalBalance`, dismissible status cards, visual Deposit Guide + embedded YouTube player, Withdrawal History pagination, History Chain `roundResults` / `blockReason` / `Your winnings` / Winner Cartela modal, `SupportContactLinks` offline fallback, Sound Manager dedupe + `visibilityState` guard + `SoundToggle` sync.
- **Telegram SDK & i18n:** Add `safeAreaInset` / `--tg-viewport-stable-height` / real `pb-safe`, `disableVerticalSwipes()`, `webApp.onEvent("themeChanged")`, `setBottomBarColor()`, `webApp.openLink()`, and BackButton stack safety; translate all 79 `messagesFlow` + remaining `walletFlow` keys in `am/om/ti` and extract all 45+ hardcoded English UI strings.
- **Automated Contract & Integration Tests:** Add contract tests verifying TG API mappers and socket handlers against real Backend serializer fixtures, BFF proxy auth/retry tests, and critical UI component tests.
