# Telegram Mini App Authentication Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the authentication and authorization system in the Telegram Mini App (Next.js 16 / React 19) to match and refine the mobile app's authentication flow (Silent Telegram Auth, Phone + Password Login, Registration with SMS OTP, Forgot Password with SMS OTP, Telegram Phone Linking, and Guest Action Interception for live gaming, cartela purchases, and wallet operations) adhering strictly to SOLID principles and reusable component design.

**Architecture:** Layered feature architecture separating HTTP transport (`auth.api.ts`), server state caching (`auth.queries.ts`), central client auth state & action guarding (`auth-context.tsx` & `use-auth.ts`), modular UI primitives (`AuthInput`, `PhoneInputGroup`, `OtpCodeInput`), view controllers (`LoginView`, `RegisterView`, `ForgotPasswordView`, `PhoneLinkView`, `GuestPromptView`), and a single mounted orchestrator (`AuthModal`) invoked imperatively or reactively from any screen.

**Tech Stack:** Next.js 16 App Router, React 19, `@tanstack/react-query`, Axios, Telegram WebApp SDK, Tailwind CSS v4, `sonner`, `next-intl`.

## Global Constraints

- Must strictly adhere to SOLID principles: Single Responsibility per file, Open/Closed modal views, Interface Segregation for input/props, Dependency Inversion via `useAuth()` hook.
- Must eliminate bugs in existing auth code (e.g., `apiClient` calling `/auth/me` instead of `/users/me`, mismatch in `data.tokens.accessToken`).
- Clean, organized UI overriding generic AI defaults, using app theme tokens (purple-700 / amber-500 / slate-900), haptic feedback, and responsive layouts down to 360px mobile width.
- Support all 4 app locales (`en`, `am`, `om`, `ti`).
- Must pass `pnpm tsc --noEmit` with zero errors.

---

## User Review Required

> [!IMPORTANT]
> **Guest Access Philosophy**: Following modern Telegram Mini App best practices, unauthenticated users can freely explore the Lobby, view active games, examine cartela patterns, and test dabber colors. However, any **monetary or stateful action** (purchasing cartelas, quick-buying, claiming Bingo, depositing, withdrawing, or viewing wallet balances) is immediately intercepted with an elegant **Guest Auth Prompt** allowing 1-tap fast Telegram connection, Phone Login, or Registration.

> [!NOTE]
> **API Endpoint Alignment**: In `FriendsBingo-backend`, the user profile endpoint is `GET /users/me` (not `/auth/me`). The backend authentication routes are:
> - `POST /auth/login` (Phone + Password)
> - `POST /auth/request-register-otp` (Phone)
> - `POST /auth/register` (FullName + Phone + Password + OTP)
> - `POST /auth/request-password-reset-otp` (Phone)
> - `POST /auth/reset-password` (Phone + OTP + NewPassword)
> - `POST /auth/telegram/start` (initData or telegram widget)
> - `POST /auth/telegram/request-otp` (Ticket + Phone)
> - `POST /auth/telegram/complete` (Ticket + Phone + OTP)
> - `POST /auth/logout` (RefreshToken + DeviceId)
> - `GET /users/me` (Bearer JWT profile)

---

## Proposed Changes

### Component 1: Core Auth Domain, Transport & State (`features/auth`, `lib/http`, `lib/utils`)

#### [MODIFY] `src/features/auth/auth.types.ts`
- Add interfaces for `LoginCredentials`, `RegisterCredentials`, `ResetPasswordCredentials`, `AuthModalMode`, and `AuthContextValue`.
- Update `User` interface to match backend profile response (`GET /users/me`).

```typescript
export type AuthModalMode = 
  | "guest_prompt"
  | "login"
  | "register"
  | "forgot_password"
  | "link_phone";

export interface LoginCredentials {
  phoneNumber: string;
  password: string;
  deviceId?: string;
}

export interface RegisterCredentials {
  fullName: string;
  phoneNumber: string;
  password: string;
  otp: string;
  deviceId?: string;
}

export interface ResetPasswordCredentials {
  phoneNumber: string;
  otp: string;
  newPassword: string;
}
```

#### [MODIFY] `src/features/auth/auth.api.ts`
- Fix endpoint bug: Change `GET /auth/me` to `GET /users/me`.
- Add `login(credentials)` calling `POST /auth/login` and storing tokens.
- Add `requestRegisterOtp(phoneNumber)` calling `POST /auth/request-register-otp`.
- Add `register(credentials)` calling `POST /auth/register` and storing tokens.
- Add `requestPasswordResetOtp(phoneNumber)` calling `POST /auth/request-password-reset-otp`.
- Add `resetPassword(credentials)` calling `POST /auth/reset-password`.
- Add server-side logout calling `POST /auth/logout` with refreshToken and deviceId before clearing storage.

#### [MODIFY] `src/lib/http/api-client.ts`
- Fix silent re-authentication token extraction: support both `data.accessToken` and `data.tokens?.accessToken`.
- Support graceful 401 token clearing and propagation.

#### [MODIFY] `src/lib/utils/phone.util.ts`
- Align Ethiopian phone normalization and formatting with backend rules (`normalizeEthiopianPhone`, `isValidEthiopianPhone`, `formatDisplayEthiopianPhone`).

#### [MODIFY] `src/features/auth/auth.queries.ts`
- Add TanStack mutations:
  - `useLoginMutation()`
  - `useRegisterMutation()`
  - `useRequestRegisterOtpMutation()`
  - `useRequestPasswordResetOtpMutation()`
  - `useResetPasswordMutation()`
  - `useLogoutMutation()`

#### [NEW] `src/features/auth/auth-context.tsx` & `src/features/auth/use-auth.ts`
- Create `AuthProvider` and `useAuth()` hook that provides:
  - `user: User | null`
  - `isAuthenticated: boolean`
  - `isLoading: boolean`
  - `openAuthModal(mode, ticket)`
  - `closeAuthModal()`
  - `requireAuth(actionCallback, promptMode)`: If authenticated, immediately runs callback; if not, stores callback and opens `AuthModal`. Upon successful login/registration, automatically runs callback and clears it!
  - `logout()`: Graceful logout with query cache reset and toast feedback.

---

### Component 2: Reusable UI Primitives & Auth Modal System (`features/auth/components`)

#### [NEW] `src/features/auth/components/auth-input.tsx`
- Polished, reusable form input supporting:
  - Floating/crisp labels, helper text, inline error state.
  - Password visibility toggle (eye icon).
  - Left icon slots (e.g., phone, lock, user).

#### [NEW] `src/features/auth/components/otp-code-input.tsx`
- Segmented 6-digit OTP component:
  - Auto-advance on keystroke, backspace focus shifting.
  - Clipboard paste support (paste 6-digit code auto-fills all boxes).
  - Integrated 60s countdown resend button.
  - Haptic feedback on input.

#### [NEW] `src/features/auth/components/views/login-view.tsx`
- Clean phone + password sign-in view.
- Link to forgot password and switch to registration.
- Telegram 1-tap option if inside or outside Telegram.

#### [NEW] `src/features/auth/components/views/register-view.tsx`
- Step 1: Full Name, Ethiopian Phone Number, Password, Confirm Password.
- Validates fields, triggers `requestRegisterOtp`.
- Step 2: 6-digit OTP verification panel with countdown timer.
- On verification, creates account, logs user in, and auto-executes pending action.

#### [NEW] `src/features/auth/components/views/forgot-password-view.tsx`
- Step 1: Phone number entry -> triggers `requestPasswordResetOtp`.
- Step 2: 6-digit OTP + New Password + Confirm Password -> triggers `resetPassword`.
- On success, prompts user to sign in or auto-signs in.

#### [NEW] `src/features/auth/components/views/phone-link-view.tsx`
- Refactored phone link flow for Telegram challenges (`status === "needs_phone"`).
- Reuses `AuthInput` and `OtpCodeInput` for consistent UX.

#### [NEW] `src/features/auth/components/views/guest-prompt-view.tsx`
- Clean bottom-sheet modal matching mobile app's `guest_auth_prompt_sheet`:
  - Engaging headline: "Join Friends Bingo to Play & Win"
  - Explains benefits: Buy cartelas, play live draws, cash out real ETB.
  - CTAs: "Sign In", "Create Account", and "Connect with Telegram".

#### [NEW] `src/features/auth/components/auth-modal.tsx`
- Single master dialog orchestrating view switching with smooth transitions and Back navigation.
- Accessible backdrop blur, keyboard friendly, Telegram back-button integration.

#### [MODIFY] `src/features/auth/index.ts`
- Export all public components, hooks, and types cleanly without leaking internal files.

---

### Component 3: Integration Across Mini App Screens & Layout

#### [MODIFY] `src/app/[locale]/tma-layout-client.tsx`
- Wrap app with `AuthProvider`.
- Render `<AuthModal />` at layout level.
- Keep automatic Telegram initData detection on startup, opening `AuthModal` in `link_phone` mode when backend returns `needs_phone`.

#### [MODIFY] `src/components/shared/header.tsx`
- When unauthenticated: Show a sleek "Sign In" pill `[🔑 Sign In]` instead of empty wallet balance, opening `AuthModal("login")` on click.
- When authenticated: Show live wallet balance with link to `/wallet`.

#### [MODIFY] `src/features/games/components/live-arena-view.tsx`
- In `handleRegisterSelected` and `handleQuickBuy`: Guard with `requireAuth(() => ... , "guest_prompt")`. Unauthenticated players are prompted to sign in before reserving cards.
- In `ClaimButton`: Guard Bingo claims if unauthenticated.

#### [MODIFY] `src/app/[locale]/cartelas/page.tsx`
- If unauthenticated, display an encouraging guest banner above the cartela list with CTA: "Sign In to Register Cartelas".

#### [MODIFY] `src/app/[locale]/wallet/page.tsx`
- If unauthenticated, show a clean Guest Wallet card explaining deposit methods and prizes with a primary CTA "Sign In to View Wallet & Deposit".

#### [MODIFY] `src/app/[locale]/profile/page.tsx`
- If unauthenticated: Show guest state with avatar placeholder, "Sign In" and "Create Account" buttons.
- If authenticated: Full profile, working "Sign Out" button utilizing `useAuth().logout()`.

#### [MODIFY] `src/messages/{en,am,om,ti}.json`
- Add localized strings for login, registration, OTP, reset password, and guest prompts across all 4 supported languages.

---

## Verification Plan

### Automated Tests & Quality Gates
- Run `pnpm tsc --noEmit` to ensure strict TypeScript compliance with zero errors.
- Run `pnpm lint` to ensure ESLint rules pass.

### Manual Verification
1. **Silent Telegram Auth**: Open app with valid initData / mock dev user -> Verify user is authenticated automatically.
2. **Phone Linking Challenge**: In mock or new Telegram user without phone -> Verify `AuthModal` opens in `link_phone` mode, sends SMS OTP, and links phone successfully.
3. **Guest Exploration & Interception**:
   - Clear tokens to simulate guest.
   - Navigate to `/play` (Live Arena) -> Click "Quick Buy 1" -> Verify `guest_prompt` modal appears.
   - Click "Sign In" inside modal -> Transitions to `login` view.
   - Log in with valid credentials -> Modal closes and the quick-buy or arena action completes.
4. **Registration Flow**:
   - Open AuthModal -> Click "Create Account" -> Fill full name, phone number, password -> Click "Send Verification Code".
   - Verify transition to OTP input -> Enter OTP -> Verify registration succeeds, JWT tokens stored, and user profile loads.
5. **Forgot Password Flow**:
   - From login view, click "Forgot Password?" -> Enter phone number -> Submit -> Enter OTP and new password -> Verify password resets successfully.
6. **Wallet & Profile Guest Experience**:
   - As guest, visit `/wallet` -> Verify informative guest state with "Sign In" button.
   - As guest, visit `/profile` -> Verify guest profile view with "Sign In" button.
   - Log in -> Verify both screens dynamically update to live balances and user details.
7. **Logout**:
   - Go to Profile -> Click "Sign Out" -> Verify tokens are cleared, server session revoked, and header displays "Sign In".
