# Friends Bingo — Telegram Mini App Complete Gap Analysis

**Audit Date:** 2026-11-25  
**Mode:** Strictly Read-Only Multi-Repo Forensic Code Audit (`/systematic-debugging`, `/code-reviewer`, `/analyze-project`, `/domain-modeling`, `/research`)  
**Repositories & Verified Heads Audited:**
- **Telegram Mini App (`bingo-game-tg-bot`)**: branch `main` @ `e143a3f` (`fix(auth): resolve session expiration loop and complete authentication flows`)
- **Backend (`Friends-bingo-backend`)**: branch `feat/tg-miniapp` @ `37b3511` (`perf(realtime): detect dead connections faster and add a liveness check`)
- **Flutter Mobile App (`friends-bingo-mobile`)**: branch `development` @ `88ed433` (`fix(games): trigger winner dialog auto-show on socket finished and API completion`)

---

## 1. Executive Summary & Baseline Health

Switching from earlier legacy branches to `bingo-game-tg-bot` `main` (`e143a3f`) shows that **most core gameplay, Big Game, BFF cookie auth, and smart deposit flows are already implemented**. However, direct cross-repository comparison against `Friends-bingo-backend` (`feat/tg-miniapp`) and `friends-bingo-mobile` (`development`) uncovers **6 P0 blockers/runtime bugs**, **5 P1 contract/i18n/auth defects**, and **several P2 Mobile feature-parity & UX gaps** inside the Telegram Mini App.

### Baseline Verification Checks (`bingo-game-tg-bot` @ `e143a3f`)
- **Unit & Integration Tests (`pnpm test`)**: **88/88 tests passed** across 9 test suites (`0` failures).
- **Linter (`eslint`)**: `0` errors, `5` warnings.
- **Typecheck (`tsc --noEmit`)**: Fails only on stale generated validator files (`.next/dev/types/validator.ts`, `.next/types/validator.ts`) referencing deleted routes (`[...rest]/page.js`, `telegram-link-challenge/route.js`) from before the branch switch; application TypeScript sources are clean once `.next` is rebuilt.

---

## 2. Already Implemented on `main` (Verified Not Missing)

To prevent duplicate or regression work, the following capabilities **already exist** in `bingo-game-tg-bot` (`main` @ `e143a3f`) and should **not** be re-implemented from scratch:

1. **Backend Port & BFF Cookie Architecture**:
   - Default backend port is `4000` ([`app-config.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/config/app-config.ts)).
   - HttpOnly NextAuth JWT session cookies + single-flight refresh + `/api/auth/socket-token` + Telegram silent `initData` fallback ([`bff-session.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/bff-session.ts), [`route.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/auth/socket-token/route.ts)).
2. **Live Arena, State Engine & Claims**:
   - Gap-aware ball merge, server-clock offset smoothing, Wake Lock, `realtime:ping` liveness recovery ([`live-state-engine.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/live-state-engine.ts), [`use-arena-socket-sync.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/hooks/use-arena-socket-sync.ts)).
   - 2-column Warm Casino cartela cards (`CartelaCard`), smart/lines/manual sorting, inline 5x15 caller board (`InlineCallerBoard`), collapsible info strip (`CollapsibleLiveTopSection`), Chain Game round ladder, and Missed-Round split preview ([`cartela-card.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/cartelas/components/cartela-card.tsx), [`called-ball-strip.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/called-ball-strip.tsx), [`missed-live-game-preview.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/arena/missed-live-game-preview.tsx)).
   - Idempotent `ClaimStore` with persisted `claimAttemptId`, retry/recheck backoff, and `useAutoBingo` ([`claim-store.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/claims/claim-store.ts), [`use-auto-bingo.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/claims/use-auto-bingo.ts)).
3. **Full Big Game Lifecycle**:
   - 7-phase resolver (`resolveBigGamePhase`), scheduled/waiting/registration/live/finishedReview views, concurrent next-round registration, multi-round winner history, and dismissal ledger ([`big-game-phase.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/domain/big-game-phase.ts), [`page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/play/big-game/page.tsx)).
4. **Smart Deposit & Telebirr Local Verification**:
   - Telebirr/CBE smart SMS/URL parser, server-side HTML receipt scraper `/api/telebirr-receipt/[ref]`, pending verification attempt polling/recovery, and realtime `deposit:updated` / `withdrawal:updated` cards ([`smart-deposit-parsers.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/domain/smart-deposit-parsers.ts), [`telebirr-receipt-preview.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/telebirr-receipt-preview.ts), [`use-deposit-flow.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/hooks/use-deposit-flow.ts)).
5. **Broadcasts `messagesFlow` i18n**:
   - `messagesFlow` namespace has full `en` / `am` / `om` / `ti` key parity and `0` untranslated English fallbacks across all 4 locales.

---

## 3. Severity-Ranked Gaps, Bugs & Contract Mismatches

### Deep Root-Cause Trace: Why `"Session expired"` & Auth Failures Still Loop on `main` (`e143a3f`)

While commit `e143a3f` added `SessionExpiryCoordinator` and `bff-public-paths.ts` to block the most obvious guest `401` toast storm, deep code inspection of [`auth-context.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/auth-context.tsx), [`backend-fetch.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/backend-fetch.ts), [`bff-session.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/bff-session.ts), [`next-auth.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/next-auth.ts), [`bff/[...path]/route.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/bff/%5B...path%5D/route.ts), and [`api-client.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/http/api-client.ts) confirms **6 active root causes** that still trigger repeated `"Session expired"` loops, unintended logouts, and broken unauthenticated/guest transitions:

1. **Sequential Refresh-Token Reuse Race (`backend-fetch.ts:97-144` + `bff-session.ts:137` + `next-auth.ts:362`)**:
   - `inFlightRefreshes` only deduplicates *simultaneous* server fetches and deletes `refreshToken` immediately inside `finally` (`line 138`).
   - When multiple client queries (`/api/auth/socket-token`, `/api/auth/session`, `/api/bff/wallet/me`, `/api/bff/notifications/broadcasts`) are dispatched right around token expiry, request #1 finishes refreshing and sends `Set-Cookie: <newToken>` while request #2 (using the old browser cookie before Chrome/WebView commits `Set-Cookie`) hits NestJS `/auth/refresh` milliseconds later with the **already-rotated `refreshToken`**. NestJS detects token reuse, revokes the session family, returns `401`, and forces `"Session expired"`.
   - **TMA Fix**: Retain a short-lived (`~15s`) completed-refresh result cache keyed by the old `refreshToken` in `backend-fetch.ts`, returning the already-rotated token pair instead of hitting NestJS again.
2. **Split-Brain Cookie Deletion (`session-cookie.ts` + `next-auth.ts:67` + `bff-session.ts:40-41`)**:
   - `bff-session.ts` reads **both** `primaryName` and `fallbackName` (`__Secure-fb.session-token` and `fb.session-token`), whereas NextAuth (`next-auth.ts:67`) only sets/deletes `primaryName`.
   - When switching between HTTP (`localhost:3000`) and HTTPS tunnels (`NEXT_PUBLIC_TMA_URL=https://...` or `trycloudflare.com`), `signOut({ redirect: false })` deletes only `primaryName`, leaving `fallbackName` alive to keep sending the dead/revoked JWT to `/api/bff/*` every 5+ seconds!
3. **Both Halves of Business `401` Isolation Missing (`route.ts` + `api-client.ts:201-204`)**:
   - Despite `CLAUDE.md` documenting `BUSINESS_401_PATHS` + `x-auth-session-valid: true`, [`route.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/bff/%5B...path%5D/route.ts#L133-L177) neither skips `/auth/refresh` nor sets `x-auth-session-valid: true`, AND [`api-client.ts#L202`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/http/api-client.ts#L202) does **not** check `response.headers.get("x-auth-session-valid") === "true"` before calling `sessionExpiredHandler()`.
   - Result: Wrong password in `POST /auth/change-password`, wrong password in `POST /withdrawals`, or tapping `Link Telegram` (`POST /auth/telegram/link`) triggers `401 -> signOut -> "Session expired"`.
4. **Premature `setSignedOut(false)` + Telegram `initData` Recovery Fallback (`auth-context.tsx:128-162, 274-282`)**:
   - `openAuthModal()` clears `authPreferences.setSignedOut(false)` *before* login completes; cancelling the modal leaves `signedOut = false`, re-enabling silent Telegram login on next navigation/reload.
   - Inside `handleSessionInvalidation()`, if `initData` is >24h old (long-lived Telegram WebView) or fails recovery, it drops into `"Session expired. Please sign in again."` even after explicit business-401 invalidations or unlinked guest dismissals. Also, `/api/auth/session` / `authApi` fallback (`session?.user ?? await this.getMe()` in `auth.api.ts:44,87,114,150`) fires an unauthenticated `/users/me` (`401`) if cookies are rejected/delayed in an iframe WebView.
5. **Unauthenticated `ClaimStore.resumePersisted()` Polling (`claim-store.ts:158-173`)**:
   - `getClaimStore(sessionId).resumePersisted()` reads `localStorage` (`fb_claim_attempt:*`) and schedules backoff calls to `GET /games/sessions/:id/bingo-claims/:id` (JWT-only) even when `isAuthenticated === false`.
6. **Incomplete `bff-public-paths.ts` List**:
   - Misses `games`, `games/slots/:id`, and `games/sessions/:id/winner-result` (while listing nonexistent `games/history`), and `GET /cartelas/:cartelaId/board` is JWT-only on backend.

### P0 — Critical / Broken End-to-End Flows

#### P0-1: `POST /auth/telegram/link` Fails Cryptographic Verification for Mini App Users
- **Backend Evidence**:
  - [`auth.service.ts#L1108-L1111`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/auth/auth.service.ts#L1108-L1111): `linkTelegram()` validates `dto.telegram` via `this.telegramAuthService.verifyTelegramPayload(dto.telegram)`.
  - [`telegram-auth.service.ts#L79-L92`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/auth/telegram-auth.service.ts#L79-L92): `verifyTelegramPayload()` computes `HMAC_SHA256(SHA256(botToken), ...)` (Telegram **Login Widget** signature over flat `{ auth_date, first_name, id, last_name, photo_url, username }`).
  - [`telegram-auth.service.ts#L103-L147`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/auth/telegram-auth.service.ts#L103-L147): `verifyTelegramInitData()` computes `HMAC_SHA256(HMAC_SHA256("WebAppData", botToken), ...)` (Telegram **Mini App** signature over all `initData` keys including `user`, `query_id`/`chat_instance`, `signature`).
- **TMA Evidence**:
  - [`auth.api.ts#L231-L258`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/auth.api.ts#L231-L258): `linkTelegramFromInitData(initData)` unpacks `user`, `auth_date`, and `hash` from Mini App `initData` and sends them as Login Widget fields to `POST /auth/telegram/link`.
- **Impact**: Any already phone-registered user who opens the Mini App and taps **Link Telegram** inside Profile/Settings will **always receive `401 Unauthorized` ("Invalid Telegram login payload")** because the Mini App `hash` was signed with `WebAppData` HMAC rather than `SHA256(botToken)`.
- **Constraint Note**: Because Backend updates are out of scope for TMA-only changes unless coordinated, this is a cross-repo blocker: Backend `POST /auth/telegram/link` (or a new Mini App link payload accepting `initData`) needs `verifyTelegramInitData` support before in-app linking from `initData` can succeed (whereas `POST /auth/telegram/start` already supports `initData` for unlinked sign-in/onboarding). Meanwhile, TMA's `linkTelegramFromInitData` should also be prepared to send `{ initData }` or embed the Login Widget fallback when outside TMA.

---

#### P0-2: Wrong Password on `change-password` or `withdrawals` Triggers Full Session Logout (`401` BFF Trap)
- **Backend Evidence**:
  - [`auth.service.ts#L700`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/auth/auth.service.ts#L700): `changePassword()` throws `401 UnauthorizedException('Current password is incorrect')`.
  - [`auth.service.ts#L765`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/auth/auth.service.ts#L765) (called by `WithdrawalsService.createWithdrawal`): wrong withdrawal password throws `401 UnauthorizedException('Incorrect password')`.
- **TMA Evidence**:
  - [`route.ts#L33-L44`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/bff/%5B...path%5D/route.ts#L33-L44) & [`route.ts#L152-L177`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/bff/%5B...path%5D/route.ts#L152-L177): Despite `CLAUDE.md` claiming `BUSINESS_401_PATHS` exists, `route.ts` has **no** `BUSINESS_401_PATHS` check and does **not** set `x-auth-session-valid: true` when forwarding business `401` responses.
  - [`api-client.ts#L201-L204`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/http/api-client.ts#L201-L204): On **any** `401` without `x-auth-session-valid: true`, `apiClient` immediately calls `sessionExpiredHandler()` -> logs out the user!
- **Impact**: Typing a wrong current password in [`SecurityPasswordModal`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/security-password-modal.tsx) or wrong password in [`WithdrawScreen`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/components/withdraw/withdraw-screen.tsx#L97-L150) retries `/auth/refresh` unnecessarily and **forcibly signs the player out of the entire app** instead of showing `"Incorrect password"`.

---

#### P0-3: Backend Error Envelope Unwrapping Broken + Blocked-User (`USER_BLOCKED`) Flow Non-Functional
- **Backend Evidence**:
  - [`http-exception.filter.ts#L95-L107`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/common/filters/http-exception.filter.ts#L95-L107): Every HTTP error returns `{ success: false, error: { statusCode, error, message, code?, details?, reason? }, timestamp, path }`.
  - Socket events emitted for moderation: `"user:blocked"` and `"user:unblocked"` (confirmed in static socket scan).
- **TMA Evidence**:
  - [`backend-fetch.ts#L35-L52`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/backend-fetch.ts#L35-L52): `extractBackendErrorMessage()` only inspects top-level `record.message` or string `record.error`; when `record.error` is an object `{ statusCode, message, code }`, it skips `record.error.message` and returns the generic `"Authentication request failed"`.
  - [`backend-fetch.ts#L99-L144`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/backend-fetch.ts#L99-L144): `refreshBackendSession()` does not detect `403` + `error.code === "USER_BLOCKED"` or propagate `blockReason`.
  - [`tma-layout-client.tsx#L48`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/tma-layout-client.tsx#L48): Listens to a **nonexistent** socket event `"user:status_changed"`, ignoring `"user:blocked"` / `"user:unblocked"`.
  - [`account-ban-overlay.tsx#L20-L65`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/security/components/account-ban-overlay.tsx#L20-L65): Hardcodes placeholder contacts (`@FriendsBingoSupport`, `+251 911 234 567`) instead of backend `/games/support-config`, and provides **no Sign Out / Switch Account button**.
- **Impact**: Auth/BFF errors lose real backend validation messages; blocked users get generic errors instead of ban details, miss realtime block/unblock events, see fake support contacts, and are trapped on the overlay without a Sign Out escape hatch.

---

#### P0-4: `GET /games/support-config` Complete Field Name Mismatch (Official Channels & Terms Never Load)
- **Backend Evidence**:
  - [`app-support-config.service.ts#L46-L54`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/app-support-config/app-support-config.service.ts#L46-L54): Returns `{ phoneNumber1, phoneNumber2, telegramUsername, termsBody }` (defaults: `0961355799`, `0983299318`, `@friendschewata`, 7-section terms in [`app-support-config.defaults.ts#L3-L28`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/app-support-config/app-support-config.defaults.ts#L3-L28)).
- **TMA Evidence**:
  - [`settings.types.ts#L28-L38`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/settings/settings.types.ts#L28-L38): `PublicSupportConfig` types `{ supportUrl, telegramChannelUrl, telegramGroupUrl, termsUrl, termsText }`.
  - [`support/page.tsx#L125-L159`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/support/page.tsx#L125-L159): Checks `supportUrl || telegramChannelUrl || telegramGroupUrl` -> **always falsy**, so Official Channels card **never renders** and support phone numbers (`phoneNumber1`, `phoneNumber2`) & `@friendschewata` Telegram link are missing!
  - [`settings-account-section.tsx#L222-L244`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/settings/components/settings-account-section.tsx#L222-L244): Checks `supportConfig?.termsText` -> **always `undefined`**, so Terms & Conditions always renders a 3-point hardcoded fallback instead of backend `termsBody`.

---

#### P0-5: `GET /games/registration-cashback-config` Complete Schema Mismatch (Cashback Tiers Hidden)
- **Backend Evidence**:
  - [`registration-cashback-config.service.ts#L62-L65`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/registration-cashback/registration-cashback-config.service.ts#L62-L65): Returns `{ enabled: boolean, tiers: Array<{ minCartelasInSession: number, rewardEtb: string }> }`.
- **TMA Evidence**:
  - [`wallet.types.ts#L186-L193`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/wallet.types.ts#L186-L193): Expects `{ enabled, minimumCartelas, cartelaThreshold, cashbackAmount, rewardBonusCartelas, description }`.
  - [`balance-card.tsx#L69-L77`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/components/balance-card.tsx#L69-L77): Renders `cashback.description` -> always `undefined` (falls back to generic `"Earn rewards when registering cartelas"` without showing actual cartela thresholds or ETB rewards, and neither registration panel nor Big Game shows cashback tier progress).

---

#### P0-6: 9 Missing i18n Keys in Base `en.json` Used by Active Components
- **Evidence (Verified by static scan + source inspection)**:
  - Root namespace missing (`3`): `arena.sort.smart`, `arena.sort.lines`, `arena.sort.manual` — used directly via `` t(`sort.${mode}`) `` in [`called-ball-strip.tsx#L158`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/called-ball-strip.tsx#L158) whenever `evaluations.length > 1` (`showSortControls = true`).
  - `arena` namespace missing (`6`):
    - `category.BONUS`, `category.BIG_GOTD`, `category.BIG_GAME`, `category.CHAIN_GAME` — used in [`game-compact-info-bar.tsx#L121-L139`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/top-bar/game-compact-info-bar.tsx#L121-L139), [`collapsible-live-top-section.tsx#L79`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/top-bar/collapsible-live-top-section.tsx#L79), and [`big-game-announcement-banner.tsx#L47`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/big-game-announcement-banner.tsx#L47).
    - `phase.liveCalling` — used in [`big-game-announcement-banner.tsx#L93`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/big-game-announcement-banner.tsx#L93).
    - `tickets` — missing under `arena` namespace across `en/am/om/ti`.
- **Impact**: `next-intl` throws missing-message errors / renders raw key strings (`arena.sort.smart`, `arena.category.CHAIN_GAME`, etc.) during multi-card gameplay, special game categories, and live Big Game banners.

---

### P1 — High-Severity Contract, Auth, Security & Localization Bugs

#### P1-1: `SecurityPasswordModal` Flow, OTP Widget & Error Parsing Defects
- **Evidence**: [`security-password-modal.tsx#L155, #L267-L268`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/security-password-modal.tsx#L155) vs Backend `auth.service.ts` (`setPassword`):
  1. Shows `"Set via OTP"` tab even when `hasPassword === true` (backend rejects `POST /auth/set-password` with `400 BadRequestException` if the user already has a password).
  2. Uses raw `<input maxLength={8} placeholder="123456">` instead of 4-digit `<OtpCodeInput length={4}>` (GeezSMS sends 4-digit OTPs, and `request-set-password-otp` has no resend cooldown timer).
  3. Missing `maxLength={72}` password cap (bcrypt 72-byte truncation limit enforced by backend DTOs) across `SecurityPasswordModal`, [`RegisterView`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/register-view.tsx), [`LoginView`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/login-view.tsx), and [`ForgotPasswordView`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/forgot-password-view.tsx).
  4. Manually inspects `(err as { response... })?.response?.data?.message` instead of `getAuthErrorMessage(err, ...)` (so `ApiError` messages are lost).

#### P1-2: Phone Validation Allows `07...` Numbers Rejected by OTP Service
- **Evidence**:
  - [`phone.util.ts#L26-L40`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/utils/phone.util.ts#L26-L40): Accepts `07XXXXXXXX` / `+2517XXXXXXXX` (Safaricom) and auth views prompt `"09XXXXXXXX or 07XXXXXXXX"`.
  - [`otp.service.ts#L29`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/auth/otp.service.ts#L29): `ETHIO_TELECOM_MOBILE = /^2519\d{8}$/` strictly restricts OTP delivery to `2519...` Ethio Telecom numbers.
- **Impact**: Users registering or linking Telegram with an `07...` number pass client validation and then fail server-side OTP delivery with an unhelpful rejection. (Note: Telebirr withdrawal payouts may remain broader if intended, whereas OTP auth flows require Ethio Telecom `09...`/`+2519...`).

#### P1-3: Massive `walletFlow` Translation Debt + Hardcoded English Across Auth & Core Pages
- **Verified `walletFlow` Untranslated Keys (`=== en.json`)**:
  - **Amharic (`am.json`)**: **65 keys** left in raw English (`deposit*`, `txType*`, `withdraw*`, `walletGuest*`, `retry`).
  - **Tigrigna (`ti.json`)**: **65 keys** left in raw English.
  - **Afaan Oromoo (`om.json`)**: **95 keys** left in raw English (nearly the entire wallet/deposit/withdrawal flow!).
- **Hardcoded English Copy Bypassing `useTranslations()`**:
  - Auth views: [`login-view.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/login-view.tsx), [`register-view.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/register-view.tsx), [`phone-link-view.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/phone-link-view.tsx), [`guest-prompt-view.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/guest-prompt-view.tsx), [`forgot-password-view.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/views/forgot-password-view.tsx), [`otp-code-input.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/auth/components/otp-code-input.tsx).
  - Full pages & shell: [`header.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/components/shared/header.tsx) (`"Sign In"`, `"Hi, ..."`), [`leaderboard/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/leaderboard/page.tsx) (`"House Champions"`, tabs, `"wins"`, `"games won"`), [`history/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/history/page.tsx) & [`game-history-detail-modal.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/history/components/game-history-detail-modal.tsx), [`cartelas/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/cartelas/page.tsx), [`notifications/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/notifications/page.tsx), [`support/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/support/page.tsx) (categories, FAQs, labels), [`settings-view.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/settings/components/settings-view.tsx) & sub-sections, [`profile/sessions/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/profile/sessions/page.tsx), [`live-arena-view.tsx#L410, #L361-L362`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/live-arena-view.tsx#L410) (`"Add More Cartelas"`, `"Join This Round"`, `"Final claim window"`), [`winner-dialog.tsx#L123, #L133`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/winner-dialog.tsx#L123), and [`wallet/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/wallet/page.tsx) guest view.

#### P1-4: BFF Proxy Guardrails, Timeouts & Documentation Drift (`CLAUDE.md` vs `route.ts`)
- **Evidence**: [`bff/[...path]/route.ts#L33-L44, #L68, #L125-L177`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/bff/%5B...path%5D/route.ts#L33-L44):
  1. `BLOCKED_PATHS` only blocks 5 paths (`auth/login`, `auth/register`, `auth/refresh`, `auth/telegram/start`, `auth/telegram/complete`), whereas `CLAUDE.md` documents blocking `verify-otp`, `logout`, `admin/*`, `telegram/*`, `sms/*`, `metrics` too. Any non-GET BFF call to `/admin/*` relies purely on backend RBAC rather than BFF path defense-in-depth.
  2. BFF `fetch()` calls (lines `125`, `144`) have **no `AbortController` timeout**, so hung backend verification/registration requests can hold Next.js serverless routes past client timeouts.
  3. Uses `req.text()` unconditionally instead of preserving binary/multipart payloads when needed.

#### P1-5: Telegram Mini App SDK Integration Gaps (Theme Sync, `startapp`, Swipes, BackButton)
- **Evidence**:
  1. [`theme-provider.tsx#L45-L56`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/providers/theme-provider.tsx#L45-L56): Computes `systemTheme` inside `useMemo(..., [])` once on mount; changing theme in Telegram (`themeChanged` WebApp event) or OS `(prefers-color-scheme: light)` does **not** update `"system"` theme dynamically.
  2. **Deep Link `startapp` Parameter**: [`telegram-deeplink.util.ts`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/telegram/telegram-deeplink.util.ts) sends `web_app` URLs directly (`/play/<id>`, `/wallet/deposits`, `/wallet/withdrawals`, `/wallet/transactions`, `/support`, `/notifications`), which work via Next routing. However, if a user opens a share/invite link via `t.me/<bot>?startapp=...`, TMA (`tma-provider.tsx` / `tma-layout-client.tsx`) does not inspect `webApp.initDataUnsafe.start_param` or `?tgWebAppStartParam=` to deep-link navigate.
  3. **Vertical Swipes**: `tma-provider.tsx` calls `ready()` and `expand()`, but does not call `webApp.disableVerticalSwipes?.()` (Telegram Bot API 7.7+), leaving scrollable sheets/2-col cartela grids vulnerable to accidental Mini App collapse/close swipes on mobile Telegram.
  4. **BackButton Stack Collision**: [`telegram-back-button.tsx#L33-L44`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/components/shared/telegram-back-button.tsx#L33-L44) unconditionally calls `webApp.BackButton.hide()` on unmount — if a sub-screen or nested live view mounts/unmounts a BackButton hook while another BackButton owner is still active, it hides the button prematurely.

---

### P2 — Medium / Low Gaps & Mobile Feature Parity Delta

#### P2-1: Leaderboard Missing Features Present in Mobile & Normalized API
- **Evidence**: [`leaderboard.api.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/leaderboard/leaderboard.api.ts) normalizes `me` (`{ rank, cartelaWins, gamesWon }`), `labelStart`/`labelEnd`, and `LAST_WEEK` period — matching Mobile's [`house_champions_screen.dart`](file:///d:/PROJECTS/bingo/friends-bingo-mobile/lib/src/features/games/leaderboard/presentation/screens/house_champions_screen.dart).
- **Gaps in [`leaderboard/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/leaderboard/page.tsx)**:
  1. Drops `"LAST_WEEK"` from `PERIOD_TABS`.
  2. Ignores `data.me` completely (authenticated player cannot see their own rank/wins if outside Top list or highlighted in the list).
  3. Ignores `labelStart` / `labelEnd` date window label and has no Retry button on error state.

#### P2-2: Winner Dialog Auto-Show vs Manual-Open & Visual Parity
- **Evidence**:
  - Mobile commit `88ed433` ([`live_game_orchestration.dart`](file:///d:/PROJECTS/bingo/friends-bingo-mobile/lib/src/features/games/presentation/screens/live_game_orchestration.dart)) auto-opens the Winner Cartela Dialog on `game:finished` and upon queued `/winner-results` completion.
  - TMA [`winner-dialog.tsx#L67-L70`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/winner-dialog.tsx#L67-L70) & [`live-arena-view.tsx#L365-L370`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/games/components/live-arena-view.tsx#L365-L370) intentionally keep Winner Dialog as an optional bottom sheet opened via **"View Boards"** button so it doesn't block switching/registering next round.
  - **Gap**: Even if manual-open is intentional in TMA, there is no auto-toast/celebration prompt or winner cartela summary pill inside `RoundFinishedBanner` when `winnerResults` loads asynchronously after `game:finished`, unless the user taps "View Boards". Also worth confirming whether Big Game multi-round / Chain Game auto-show on win (`iWon`) is desired.

#### P2-3: Cross-Device Pending Deposit Recovery Without LocalStorage Marker
- **Evidence**: [`use-deposit-flow.ts#L282-L321`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/hooks/use-deposit-flow.ts#L282-L321) only calls `GET /deposits/verification-attempts/active` if `walletStorage.getPendingAttempt(userId)` already exists in `localStorage`.
- **Gap**: If a user starts a deposit in Mobile (or another Telegram device) and opens TMA Deposit screen, TMA will not restore the active pending verification attempt because `localStorage` lacks the attempt key.

#### P2-4: Header Balance Pill, Avatar Sync & Settings UX Parity
- **Header (`header.tsx`)**: Unlike Mobile/casino dashboards, header shows only logo/name + notifications/support/language/sound; no compact clickable Wallet Balance / Bonus Cartela pill for authenticated players.
- **Sound Toggle Sync (`sound-toggle.tsx` & `sound-settings` page)**: [`sound-toggle.tsx#L7`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/components/shared/sound-toggle.tsx#L7) stores local `useState(() => soundEffects.getMuted())` without subscribing to updates, so muting/unmuting on `/settings/sound` leaves the header icon stale until page reload. Also `useState(() => localStorage...)` in 5 client components (`SoundToggle`, `SoundSettingsPage`, `NotificationPreferencesPage`, `CartelasPage`, `SettingsPreferencesSection`) risks React SSR/client hydration mismatches when stored values differ from defaults.
- **First-Launch Onboarding (`FirstLaunchPreferencesScreen`)**: Mobile provides a dedicated [`first_launch_preferences_screen.dart`](file:///d:/PROJECTS/bingo/friends-bingo-mobile/lib/src/features/settings/presentation/screens/first_launch_preferences_screen.dart) to pick Theme & Language on first launch; TMA jumps directly into `/[locale]/play` defaulting to `en` + `system` theme without prompting for `am`/`om`/`ti` (even via Telegram `tgUser.language_code`).
- **Missing Locale Error Boundary**: `src/app/global-error.tsx` exists, but `src/app/[locale]/error.tsx` does **not** exist (route-level runtime crashes blow away the locale provider, header, bottom nav, and i18n context).
- **Audio Preview**: Verify `/sounds/*.mp3` files (`ball_called.mp3`, `bingo_valid.mp3`, `game_start.mp3`, `winner_window.mp3` exist in `public/sounds/`), though Web Speech API (`speechSynthesis`) inside Telegram iOS/Android WebViews can silently fail or ignore rate without audio-focus feedback.

#### P2-5: Backend & Realtime Observations (Out of Scope for TMA-Only Edits, Documented for Coordination)
1. **Duplicate `@SubscribeMessage('realtime:ping')` in Backend Gateway**:
   - [`realtime.gateway.ts#L172`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/realtime/realtime.gateway.ts#L172) returns `{ ok: true, serverNow }`, whereas [`realtime.gateway.ts#L229`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/realtime/realtime.gateway.ts#L229) re-declares `@SubscribeMessage('realtime:ping')` returning only `{ ok: true }` (shadowing the first handler). TMA relies on `serverNow` from REST/other socket events for clock sync, which works, but `realtime:ping` itself omits `serverNow` on backend `feat/tg-miniapp`.
2. **`support.api.ts` Mark-Seen Field Name**:
   - Mobile [`support_repository.dart#L77`](file:///d:/PROJECTS/bingo/friends-bingo-mobile/lib/src/features/support/data/repositories/support_repository.dart#L77) reads `updated` from `POST /support/messages/me/mark-seen`, while TMA [`support.api.ts#L50`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/support/support.api.ts#L50) types `{ updatedCount?: number }` (currently unused return value).
3. **`EditProfileModal` Scope**:
   - Neither Backend (`users.controller.ts` only has `GET /me`, `feature-settings`, `notification-preferences`) nor Mobile supports server-persisted `fullName` / avatar upload yet — both Mobile and TMA persist preset avatar selection locally per `userId`.

---

## 4. Domain Model & Glossary Alignment (`GLOSSARY.md` Audit)

Checked against [`Friends-bingo-backend/GLOSSARY.md`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/GLOSSARY.md):
- **Canonical Terms Preserved Well**:
  - `Telegram Mini App` vs `Telegram Bot` distinction is clean in technical architecture.
  - `Linked Player` vs `Unlinked Telegram Visitor`: `GuestPromptView` & `PhoneLinkView` properly separate unlinked Telegram launch from linked phone+password player accounts.
  - **`GameSession`, `GameSlot`, `Cartela`, `Registration`, `ClaimAttempt`, `WinnerWindow`, `Bonus Cartela`, `Big Game Ticket`**: Consistently modeled in `games.types.ts`, `cartelas.types.ts`, and `claims.types.ts`.
- **Minor Naming / Copy Drift**:
  - Hardcoded `"Telegram / Web Session"` in `profile/sessions/page.tsx:124` and `"Edit Avatar"` / `"Edit Profile"` semantics vs `EditProfileModal` (avatar only).
  - Wallet uses `lockedBalance` mapped to `holdBalance` (`"Hold Balance"`) and `bonusCartelaBalance` -> `bonusCartelas` cleanly, while `supportConfig` and `cashbackConfig` invented non-canonical client names (`termsText`, `minimumCartelas`, `description`) that broke backend parity (P0-4 & P0-5).

---

## 5. Complete End-to-End Parity Matrix (Backend ↔ Mobile ↔ TMA)

| Domain / Capability | Backend (`feat/tg-miniapp`) | Flutter Mobile (`development`) | Telegram Mini App (`main` @ `e143a3f`) | Gap / Verdict |
|---|---|---|---|---|
| **Phone + Password Sign In** | `POST /auth/login` | `LoginScreen` | `LoginView` via BFF cookie | **Partial** — Hardcoded EN strings; `07...` accepted on client |
| **Register + SMS OTP (4-digit)** | `POST /auth/request-register-otp`, `POST /auth/register` | `RegisterScreen` | `RegisterView` + `OtpCodeInput(length=4)` | **Partial** — Hardcoded EN; `07...` accepted; no `maxLength=72` |
| **Forgot / Reset Password** | `POST /auth/request-password-reset-otp`, `POST /auth/reset-password` | `ForgotPasswordScreen` | `ForgotPasswordView` | **Partial** — Hardcoded EN; no `maxLength=72` |
| **Telegram One-Tap Auth (`initData`)** | `POST /auth/telegram/start` (`verifyTelegramInitData`) | Widget flow | `TmaProvider` silent start + `GuestPromptView` | **Implemented** |
| **Telegram Onboarding Phone Link** | `POST /auth/telegram/request-otp`, `POST /auth/telegram/complete` | `TelegramPhoneLinkScreen` | `PhoneLinkView` + ticket refresh | **Partial** — Hardcoded EN; `07...` accepted |
| **Link/Unlink Telegram in Profile** | `POST /auth/telegram/link` (`verifyTelegramPayload` ONLY!), `/unlink` | `ProfileScreen` (Widget) | `TelegramLinkCard` (`linkTelegramFromInitData`) | **BROKEN (P0-1)** — `initData` hash rejected by `verifyTelegramPayload` |
| **Set / Change Password** | `POST /auth/request-set-password-otp`, `set-password`, `change-password` (`401` on wrong pw) | Settings Password dialog | `SecurityPasswordModal` | **BROKEN (P0-2 & P1-1)** — Wrong pw logs user out; wrong tab visibility + 8-digit raw input |
| **Active Sessions & Revoke** | `GET /auth/sessions`, `DELETE /sessions/:id`, `POST /logout-others` | Profile Sessions | `/profile/sessions` | **Partial** — Hardcoded EN; logout-others works |
| **Blocked User (`USER_BLOCKED`) UX** | `403 USER_BLOCKED`, socket `user:blocked` / `user:unblocked` | Ban overlay + real support contacts | `AccountBanOverlay` + wrong socket `user:status_changed` | **BROKEN (P0-3)** — Wrong socket event, BFF drops error envelope, fake contacts, no Sign Out |
| **Lobby / Operations State** | `GET /games/operations/current`, sockets | `LiveGameScreen` | `LiveArenaView` + `ArenaIdleView` | **Implemented** |
| **Cartela Reserve (Single & Bulk)** | `POST /reserve`, `reserve-cartelas-bulk`, `confirm`, `cancel` | `RegistrationCartelaGrid` + BottomSheets | `CartelaReservationSheet` + `BulkCartelaReviewSheet` | **Implemented** |
| **Cartela Grid & Warm Casino UI** | N/A | `LiveCartelaCard`, `CartelaBoardWidget` (`cada920`) | `CartelaCard` (`density="live"`) + Dabber popover | **Implemented** (Warm Casino parity synced) |
| **BINGO Claims & Auto-Bingo** | `POST /bingo`, `GET /bingo-claims/:attemptId` | `LiveCalledNumbersController` + `auto_bingo_runtime` | `ClaimStore` + `useAutoBingo` | **Implemented** |
| **Winner Results & Winner Dialog** | `GET /winner-results`, `round-winners`, `game:finished` | Auto-show dialog (`88ed433`) | `RoundFinishedBanner` -> manual `WinnerDialog` | **Intentional Delta / P2-2** |
| **Chain Game Multi-Round** | `GET /chain-rounds`, `round-winners`, `chain:round_*` | Round ladder & inter-round pause | `CollapsibleLiveTopSection` + `WinnerWindowBanner` | **Partial (P0-6)** — Missing `arena.category.CHAIN_GAME` i18n key |
| **Big Game 7-Phase Hub** | `GET /big-game/current`, `big-game/round-winners`, `display-config` | `BigGameScreen` | `/play/big-game` + `BigGameAnnouncementBanner` | **Partial (P0-6)** — Missing `arena.category.BIG_GAME`, `arena.phase.liveCalling` keys |
| **Wallet Overview & Ledger** | `GET /wallet/me`, `GET /wallet/transactions/me` | `WalletScreen` + `WalletTransactionsScreen` | `/wallet` + `/wallet/transactions` | **Partial (P1-3)** — Missing `om`/`am`/`ti` `walletFlow` translations |
| **Cashback Tiers Config** | `GET /games/registration-cashback-config` (`{ enabled, tiers }`), `wallet:registration_cashback` | Cashback promo + celebration | `BalanceCard` + `CashbackCelebrationBanner` | **BROKEN (P0-5)** — Reads `description` instead of `tiers` |
| **Deposit & Telebirr Receipt** | `POST /deposits`, `/check-ref`, `/verification-attempts/*` | `DepositScreen` + `DepositHistoryScreen` | `DepositScreen` + `/api/telebirr-receipt/[ref]` | **Partial (P1-3 & P2-3)** — i18n untranslated; cross-device active attempt check gated on `localStorage` |
| **Withdrawals + History** | `POST /withdrawals` (`401` on wrong pw), `GET /withdrawals/me` | `WithdrawScreen` + `WithdrawHistoryScreen` | `WithdrawScreen` + `/wallet/withdrawals` | **BROKEN (P0-2)** — Wrong password logs user out via BFF `401` |
| **Leaderboard (House Champions)** | `GET /games/leaderboard/cartela-wins` | `HouseChampionsScreen` | `/leaderboard` | **Partial (P2-1)** — Missing `LAST_WEEK`, `me` rank card, date labels, i18n |
| **Game History & Replay** | `GET /games/my-history`, `called-numbers`, `winner-results` | `GameHistoryScreen` | `/history` + `GameHistoryDetailModal` | **Partial (P1-3)** — Hardcoded EN strings |
| **Broadcasts & Forced Notices** | `GET/DELETE /notifications/broadcasts`, socket `admin:broadcast*` | `BroadcastTopBanner`, `ForcedBroadcastOverlay` | `BroadcastTopBanner`, `ForcedBroadcastOverlay`, `/notifications` | **Partial** — `messagesFlow` 100% translated; `/notifications` page has hardcoded EN headings |
| **Bot Alerts -> Mini App Deep Links** | `TelegramNotifierService` (`e6c5a95`) -> `/play/:id`, `/wallet/*`, `/support`, `/notifications` | FCM Push -> GoRouter | Next `[locale]` routes match all `DIRECT_PATHS` & `/play/[gameId]` | **Partial (P1-5)** — No `?startapp` param handler if opened via bot username link |
| **Support & Admin Contact Config** | `GET /games/support-config`, `/support/messages*` | `ContactUsScreen` + `MyFeedbackScreen` + Terms | `/support` + Terms sheet | **BROKEN (P0-4)** — Support URLs & `termsText` mismatch `{ phoneNumber1, phoneNumber2, telegramUsername, termsBody }` |
| **Settings, Audio, Theme & Locale** | `/users/me/feature-settings`, `/users/me/notification-preferences` | Profile, Sound/Haptics, AutoMark/AutoBingo, FirstLaunch | `/settings`, `/settings/sound`, `/settings/notifications`, `/cartelas` | **Partial (P1-5 & P2-4)** — `systemTheme` static, `SoundToggle` desynced, no first-launch auto-locale, no `[locale]/error.tsx` |

---

## 6. Recommended Remediation Roadmap (TMA Scope + Backend Notes)

### Phase 1 — Critical Contract & Auth/BFF Fixes (P0)
1. **BFF Business `401` Passthrough & Error Unwrapping**:
   - Restore `BUSINESS_401_PATHS` (`auth/change-password`, `withdrawals`) in [`src/app/api/bff/[...path]/route.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/api/bff/%5B...path%5D/route.ts) setting `x-auth-session-valid: true`.
   - Fix `extractBackendErrorMessage()` in [`src/lib/auth/backend-fetch.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/auth/backend-fetch.ts) to unwrap nested `error.message`, `error.code`, and `error.reason` from NestJS's `HttpExceptionFilter` envelope; propagate `USER_BLOCKED` reason on `403`.
   - Add `AbortController` timeouts (e.g., 15s default, 65s for `/deposits` & bulk registration) and expand `BLOCKED_PATHS` to match `CLAUDE.md` (`admin/*`, `metrics`, `sms/*`, `auth/logout`, `auth/verify-otp`).
2. **Support & Cashback Config Contract Alignment**:
   - Update [`PublicSupportConfig`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/settings/settings.types.ts), [`support/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/support/page.tsx), [`settings-account-section.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/settings/components/settings-account-section.tsx), and [`account-ban-overlay.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/security/components/account-ban-overlay.tsx) to consume `{ phoneNumber1, phoneNumber2, telegramUsername, termsBody }` from `GET /games/support-config` (removing fake contacts from ban overlay and adding a Sign Out button).
   - Update [`RegistrationCashbackConfig`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/wallet.types.ts) and [`balance-card.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/features/wallet/components/balance-card.tsx) to parse and display `{ enabled, tiers: [{ minCartelasInSession, rewardEtb }] }`.
3. **Socket Block/Unblock Events**:
   - Replace `"user:status_changed"` in [`tma-layout-client.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/tma-layout-client.tsx) with `"user:blocked"` and `"user:unblocked"` matching Backend gateway emits.
4. **Fix Missing `en.json` Arena Keys Immediately**:
   - Add `arena.sort.{smart,lines,manual}`, `arena.category.{BIG_GAME,BIG_GOTD,BONUS,CHAIN_GAME}`, `arena.phase.liveCalling`, and `arena.tickets` across `en.json`, `am.json`, `om.json`, and `ti.json`.

### Phase 2 — Auth Polish, Telegram SDK & Localization Completion (P1)
5. **Fix `SecurityPasswordModal` & Auth Input Validation**:
   - Gate `"Set via OTP"` strictly on `!hasPassword`; replace raw OTP `<input maxLength={8}>` with `<OtpCodeInput length={4}>` + resend countdown; add `maxLength={72}` on all password inputs; use `getAuthErrorMessage`.
   - Restrict auth OTP phone validation in [`phone.util.ts`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/lib/utils/phone.util.ts) / auth views to `09...` / `+2519...` matching `ETHIO_TELECOM_MOBILE = /^2519\d{8}$/`.
6. **Telegram SDK Enhancements**:
   - Call `webApp.disableVerticalSwipes?.()` in `TmaProvider`.
   - Subscribe to `webApp.onEvent("themeChanged", ...)` and `matchMedia` in [`theme-provider.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/providers/theme-provider.tsx).
   - Ref-count or stack `BackButton` handlers and handle `tgWebAppStartParam` / `initDataUnsafe.start_param` deep links.
7. **Complete Remaining Translations (`walletFlow` + Hardcoded Components)**:
   - Translate the remaining 65 `am`, 65 `ti`, and 95 `om` keys in `walletFlow`, and move hardcoded English strings in Auth views, Header, Leaderboard, History, Cartelas Studio, Support, and Settings pages into `next-intl` message namespaces.

### Phase 3 — Mobile Feature Parity, Hydration & Tooling Cleanup (P2)
8. **Leaderboard & Deposit Recovery Parity**:
   - Add `"LAST_WEEK"` tab, `me` rank banner, date range labels, and error Retry button to [`leaderboard/page.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/[locale]/leaderboard/page.tsx).
   - Query `GET /deposits/verification-attempts/active` (or recent `PENDING` deposits) even without a local `localStorage` marker.
9. **Shell Polish & Error Boundaries**:
   - Add compact Wallet balance pill to [`header.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/components/shared/header.tsx).
   - Share sound preference subscription (`useSyncExternalStore` or custom event) between `SoundToggle` and `/settings/sound` and defer `localStorage` reads to avoid SSR hydration mismatches.
   - Add [`src/app/[locale]/error.tsx`](file:///d:/PROJECTS/bingo/bingo-game-tg-bot/src/app/%5Blocale%5D/layout.tsx) locale-level error boundary and optionally detect `tgUser?.language_code` (`am`/`om`/`ti`/`en`) on first visit.
10. **Cross-Repo Backend Notes (If Backend Coordination Allowed)**:
    - Update `POST /auth/telegram/link` in Backend (`auth.service.ts:1108`) to accept & verify Mini App `initData` via `verifyTelegramInitData` (resolving **P0-1**).
    - Remove the duplicate `@SubscribeMessage('realtime:ping')` method at [`realtime.gateway.ts#L229`](file:///d:/PROJECTS/bingo/Friends-bingo-backend/src/realtime/realtime.gateway.ts#L229) so `{ ok: true, serverNow }` at line `172` is not shadowed.
