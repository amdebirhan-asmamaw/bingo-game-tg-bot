# Telegram Bot Setup & Authentication Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the Telegram Bot setup and authentication integration across `bingo-game-tg-bot` and `FriendsBingo-backend`. Resolve the Telegram Mini App (TMA) `initData` cryptographic HMAC verification mismatch, establish a seamless authentication state machine with phone-linking and dev-mode fallback, secure webhooks, enhance bot commands with deep linking and bilingual support, and provide an automated bot registration CLI.

**Architecture:** 
1. **Authentication Bridge**: Support native Telegram Mini App `window.Telegram.WebApp.initData` validation using `HMAC_SHA256("WebAppData", botToken)` in the backend alongside legacy widget payloads.
2. **Client State Machine**: Wrap the TMA in a resilient authentication flow (`INITIALIZING` → `AUTHENTICATING` → `AUTHENTICATED` / `NEEDS_PHONE` / `DEV_FALLBACK` / `ERROR`), with unified token storage across SSR, localStorage, and Telegram CloudStorage.
3. **Bot Subsystem**: GrammY bot with deep-linking (`/start <ref_or_game>`), bilingual English/Amharic responses, WebApp Inline Keyboards, secured webhook endpoint with secret token verification, and an automated setup script (`pnpm bot:setup`) to configure `setMyCommands` and `setChatMenuButton`.

**Tech Stack:** Next.js 16 (App Router), React 19, GrammY v1.46, TypeScript 5, TanStack Query v5, Axios, NestJS, Prisma, Node.js `crypto`.

---

## User Review Required

> [!IMPORTANT]
> **TMA Cryptographic Verification Mismatch Root Cause Identified**: 
> Telegram Mini Apps generate an `initData` hash using `HMAC-SHA256(HMAC-SHA256("WebAppData", botToken), sorted_key_value_string)` where `user` is an unparsed JSON string and extra metadata (`query_id`, `auth_date`, etc.) are included. The existing backend was only checking the old Telegram Login Widget format (`SHA256(botToken)` with unpacked fields). To make real TMA authentication work seamlessly, we update `FriendsBingo-backend`'s `TelegramAuthService` to natively verify `initData` while keeping backward compatibility for the widget.

> [!TIP]
> **Local Developer Mock Mode**: 
> When testing locally in standard browsers (outside the Telegram client), `window.Telegram.WebApp.initData` is empty. The plan introduces a clean local development mock bypass (triggered when running locally or via `?mock_tg=true`) so frontend UI, wallet, and game lobbies can be previewed without needing a live Telegram bot session every time.

---

## Open Questions

None blocking. The backend schema already has `telegramId`, `telegramUsername`, and `telegramAuthChallenge` tables, and the bot token configuration is unified across both projects.

---

## Proposed Changes

### Component 1: Backend TMA `initData` Verification (`FriendsBingo-backend`)

Enable native Telegram Mini App query string validation alongside existing widget verification.

---

#### [MODIFY] `FriendsBingo-backend/src/auth/dto/telegram-auth.dto.ts`
- Add optional `initData?: string` field to `TelegramStartDto`.
- Mark `telegram` as optional so either raw `initData` (from TMA) or structured `telegram` (from Login Widget) can be provided.

```typescript
export class TelegramStartDto extends DeviceMetaDto {
  @ApiPropertyOptional({ type: TelegramAuthPayloadDto })
  @ValidateNested()
  @Type(() => TelegramAuthPayloadDto)
  @IsOptional()
  telegram?: TelegramAuthPayloadDto;

  @ApiPropertyOptional({ description: 'Raw Telegram Mini App initData string' })
  @IsString()
  @IsOptional()
  initData?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(128)
  deviceId?: string;
}
```

---

#### [MODIFY] `FriendsBingo-backend/src/auth/telegram-auth.service.ts`
- Implement `verifyTelegramInitData(initData: string): VerifiedTelegramIdentity` following the official Telegram Mini App HMAC-SHA256 specification:
  - Parse query string parameters.
  - Extract and exclude `hash`.
  - Sort keys alphabetically and format as `key=value\n`.
  - Compute secret key `HMAC-SHA256("WebAppData", botToken)`.
  - Compute signature `HMAC-SHA256(secretKey, dataCheckString)`.
  - Constant-time comparison via `timingSafeEqual`.
  - Check `auth_date` expiry (max age 24h).
  - Parse `user` JSON and return normalized `VerifiedTelegramIdentity`.

---

#### [MODIFY] `FriendsBingo-backend/src/auth/auth.service.ts`
- Update `telegramStart(dto: TelegramStartDto)`:
  - If `dto.initData` is provided, call `this.telegramAuthService.verifyTelegramInitData(dto.initData)`.
  - Otherwise if `dto.telegram` is provided, call `this.telegramAuthService.verifyTelegramPayload(dto.telegram)`.
  - Throw `BadRequestException` if neither is provided.

---

### Component 2: Frontend Authentication & Token Management (`bingo-game-tg-bot`)

Refactor authentication transport, token storage, and session lifecycle in the Mini App.

---

#### [MODIFY] `src/features/auth/auth.api.ts`
- Update `authApi.telegramStart(initData: string, deviceId?: string)` to send `{ initData, deviceId }`.
- Provide development fallback when `initData` is missing or mock mode is requested.

---

#### [MODIFY] `src/lib/auth/token-storage.ts`
- Adhere to the Liskov Substitution Principle (LSP): Provide a unified token storage engine that works seamlessly across:
  - Server-side rendering (in-memory mock store).
  - Client-side browser (`localStorage`).
  - Telegram WebApp (`window.Telegram?.WebApp?.CloudStorage` sync when available).

---

#### [MODIFY] `src/lib/telegram/tma-provider.tsx`
- Add mock user provider for local browser testing when `process.env.NODE_ENV !== "production"` or `window.Telegram` is absent.
- Expose helper utilities: `isTma`, `initData`, `user`, `themeParams`, `platform`, `expand()`, `close()`.

---

#### [MODIFY] `src/app/(tma)/layout.tsx`
- Refactor the TMA layout to include a robust authentication lifecycle:
  - Render an elegant loading splash while authenticating Telegram credentials.
  - Automatically show `PhoneLinkModal` if status is `needs_phone`.
  - Provide clear retry / error UI if network or authentication fails.
  - Once authenticated, proceed directly to Lobby and hydrate user session & wallet.

---

### Component 3: GrammY Bot Subsystem & Webhook Security (`bingo-game-tg-bot`)

Finish the bot commands, keyboard builders, webhook verification, and automated registration.

---

#### [MODIFY] `src/bot/bot.ts`
- Add deep-linking support to `/start`:
  - When user opens `t.me/FriendsBingoBot?start=<payload>`, capture payload in `ctx.match`.
  - Pass `?startapp=<payload>` to the WebApp URL button.
- Add support for Amharic greetings if user's Telegram `language_code` is Amharic (`am`).
- Register handlers for `/rules`, `/support`, `/cartelas`.

---

#### [MODIFY] `src/bot/keyboards/main-menu.keyboard.ts`
- Accept optional `startParam?: string` to support deep linking.
- Return structured Inline Keyboard with direct WebApp button, Wallet button, and Help/Rules buttons.

---

#### [MODIFY] `src/app/api/bot/route.ts`
- Implement webhook secret validation:
  - Pass `secretToken: process.env.TELEGRAM_WEBHOOK_SECRET` to `webhookCallback(bot, "std/http")`.
  - Prevent unauthorized external requests from dispatching artificial updates.

---

#### [NEW] `scripts/setup-bot.ts`
- Interactive or scripted CLI tool (`pnpm bot:setup`):
  - Fetches bot details via `bot.api.getMe()` and displays bot name and username.
  - Configures bot commands menu (`bot.api.setMyCommands`) with multilingual command descriptions (English & Amharic).
  - Configures the Telegram Chat Menu Button (`bot.api.setChatMenuButton`) with WebApp URL so that players have a permanent "🎮 Play Bingo" button in their chat UI.
  - Optionally configures the Telegram Webhook URL (`bot.api.setWebhook`) if an HTTPS TMA URL is configured.

---

#### [MODIFY] `package.json`
- Add `"bot:setup": "tsx scripts/setup-bot.ts"` script.

---

## Bite-Sized Implementation Tasks

### Task 1: Backend TMA `initData` Verification
**Files:**
- Modify: `FriendsBingo-backend/src/auth/dto/telegram-auth.dto.ts`
- Modify: `FriendsBingo-backend/src/auth/telegram-auth.service.ts`
- Modify: `FriendsBingo-backend/src/auth/auth.service.ts`

- [ ] **Step 1:** Add `initData?: string` and optionality to `TelegramStartDto` in `telegram-auth.dto.ts`.
- [ ] **Step 2:** Implement `verifyTelegramInitData(initData: string)` in `telegram-auth.service.ts` with `HMAC-SHA256("WebAppData", botToken)`.
- [ ] **Step 3:** Connect `telegramStart` in `auth.service.ts` to call `verifyTelegramInitData` when `dto.initData` is present.
- [ ] **Step 4:** Build backend (`npm run build` or `npx tsc --noEmit`) to verify zero type regressions.

---

### Task 2: Refactor Token Storage & Auth API
**Files:**
- Modify: `bingo-game-tg-bot/src/lib/auth/token-storage.ts`
- Modify: `bingo-game-tg-bot/src/features/auth/auth.api.ts`
- Modify: `bingo-game-tg-bot/src/features/auth/auth.types.ts`

- [ ] **Step 1:** Enhance `token-storage.ts` with memory fallback and LSP compliance.
- [ ] **Step 2:** Update `authApi.telegramStart` to pass `{ initData, deviceId }` to `/auth/telegram/start`.
- [ ] **Step 3:** Add local development mock support for development testing without live Telegram context.

---

### Task 3: TMA Provider & Layout Authentication State Machine
**Files:**
- Modify: `bingo-game-tg-bot/src/lib/telegram/tma-provider.tsx`
- Modify: `bingo-game-tg-bot/src/app/(tma)/layout.tsx`

- [ ] **Step 1:** Enhance `TmaProvider` to support local browser development mock identity (`?mock_tg=true`).
- [ ] **Step 2:** Refactor `TmaLayout` to manage authentication states (`AUTHENTICATING`, `AUTHENTICATED`, `NEEDS_PHONE`, `ERROR`).
- [ ] **Step 3:** Integrate `PhoneLinkModal` to handle the `needs_phone` ticket and trigger query invalidation upon successful completion.

---

### Task 4: Bot Commands, Deep Linking, and Webhook Security
**Files:**
- Modify: `bingo-game-tg-bot/src/bot/bot.ts`
- Modify: `bingo-game-tg-bot/src/bot/commands/start.command.ts`
- Modify: `bingo-game-tg-bot/src/bot/keyboards/main-menu.keyboard.ts`
- Modify: `bingo-game-tg-bot/src/app/api/bot/route.ts`

- [ ] **Step 1:** Add deep linking payload handling in `start.command.ts` and `main-menu.keyboard.ts`.
- [ ] **Step 2:** Add Amharic/English localized bot greetings in `start.command.ts`.
- [ ] **Step 3:** Add webhook secret token validation in `src/app/api/bot/route.ts`.

---

### Task 5: Automated Bot Setup CLI & Package Script
**Files:**
- Create: `bingo-game-tg-bot/scripts/setup-bot.ts`
- Modify: `bingo-game-tg-bot/package.json`

- [ ] **Step 1:** Create `scripts/setup-bot.ts` with `getMe`, `setMyCommands`, and `setChatMenuButton`.
- [ ] **Step 2:** Add `"bot:setup": "tsx scripts/setup-bot.ts"` to `package.json`.
- [ ] **Step 3:** Test `setup-bot.ts` syntax and execution.

---

## Verification Plan

### Automated Tests & Type Checking
- Run TypeScript compile check in `FriendsBingo-backend`:
  ```powershell
  cd "d:\FILES\SELF\BINGO\FriendsBingo-backend"
  npm run build
  ```
- Run lint/type check in `bingo-game-tg-bot`:
  ```powershell
  cd "d:\FILES\SELF\BINGO\bingo-game-tg-bot"
  pnpm lint
  ```

### Manual Verification
1. **Mock Dev Verification**:
   - Open TMA at `http://localhost:3000?mock_tg=true`.
   - Verify that authentication loads smoothly without throwing errors in the browser.
2. **Bot Commands Verification**:
   - Run `pnpm bot:dev` to start GrammY long-polling.
   - Send `/start` to the bot in Telegram; verify inline buttons, welcome message, and WebApp launch.
   - Send `/start ref_test123` and verify deep-link payload forwarding.
3. **Bot Setup Verification**:
   - Run `pnpm bot:setup` and confirm bot commands and WebApp chat menu button are set successfully.
