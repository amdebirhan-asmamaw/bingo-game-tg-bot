# Friends Bingo TMA — UI/UX Design System & Visual Screen Concepts

Applying `/frontend-design`, `/mobile-app-ui-design`, and `/imagegen-frontend-mobile` over the canonical Friends Bingo brand palette (`friends-bingo-mobile` `AppBranding` + `src/app/globals.css`).

---

## 1. Visual Design Tokens (60 / 30 / 10 Rule)

### Color Palette

| Role | Dark Arena Theme (Default TMA) | Warm Casino Light Theme | Usage |
| :--- | :--- | :--- | :--- |
| **60% Base Canvas** | `#0D0A14` (`--background`) | `#E8E2D8` (`--background`) | Viewport background, quiet negative space |
| **Surface / Card** | `#1A1528` (`--card`) / `#251D3A` (`--stat-pill`) | `#F3EEE6` (`--card`) / `#F7F3EC` (`--surface-raised`) | Cartela containers, wallet cards, bottom sheets |
| **30% Content & Chrome** | `#F8FAFC` (100%), `rgba(248,250,252,0.72)` (secondary) | `#2B0A57` (100%), `#4A4560` (secondary) | Typography, borders (`#C4B08A` light / `rgba(245,197,66,0.22)` dark) |
| **10% Brand Accent** | `#F5C542` (Brushed Gold) + `#4C1D95` (Royal Purple) | `#D4A937` (Antique Gold) + `#4C1D95` | Primary thumb-zone CTAs, countdown ring, active indicators |
| **Semantic Feedback** | `#16A34A` (Emerald) · `#EF4444` (Crimson) · `#FB8C00` (Amber) | `#16A34A` · `#EF4444` · `#FB8C00` | Owned cartelas / payouts · `1-Away` alert / ban · Winner window |

### B-I-N-G-O Ball & Column Spectrum
- **B**: `#2196F3` · **I**: `#E53935` · **N**: `#43A047` · **G**: `#8E24AA` · **O**: `#FB8C00` · **FREE**: `#16A34A`

### Typography & Spacing (8-Point Grid)
- **Font Families**: `Geist` + `Noto Sans Ethiopic` (English, Amharic, Tigrinya, Afaan Oromoo), paired with `Geist Mono` (`tabular-nums`) for all ETB balances, countdown timers, and 5×5 Cartela numerals.
- **Type Scale (Max 4 sizes, 2 weights)**:
  - `24px / 700` (Balance / Winner Hero)
  - `18px / 700` (Screen / Sheet Titles)
  - `14px / 500` (Body, Inputs, List Rows)
  - `12px / 500` (Helper text, Metadata, Nav labels)
- **8-Point Grid & Thumb Zone**:
  - Card padding: `16px`–`24px`; Element gap: `8px` / `12px`; Section gap: `24px` (`2×` multiplier).
  - Minimum tap target: `44×44px` on every interactive Cartela cell, picker tile, and CTA.
  - Primary financial & claim CTAs (`Confirm & Register`, `CLAIM BINGO!`, `Verify Deposit`) stay anchored in the **bottom third thumb zone** above the 5-tab navigation bar.

---

## 2. Generated Visual Screen Concepts

> Three high-craft screen mockups were generated (`Screen 1`, `Screen 2`, `Screen 4`). The remaining three screens (`Screen 3: Live Arena`, `Screen 5: Wallet & Smart SMS Deposit`, `Screen 6: Profile, Settings & Notifications`) hit the `gemini-3.1-flash-image` capacity quota and are specified below with structural wireframes. In implementation, Screen 2's picker tiles (`1–100`) and Screen 4's B-I-N-G-O column ranges + consistent 5-tab bar (`Cartelas | Play | Wallet | Champions | Settings`) follow the exact code/data rules.

### Screen 1 — Telegram Phone Linking & 4-Digit SMS OTP Auth Sheet
![Screen 1 — Telegram Phone Linking & 4-Digit SMS OTP Auth Sheet](./screen_1_auth_flow.jpg)

### Screen 2 — Game Registration Open, Countdown Ring & Cash/Bonus Toggle
![Screen 2 — Game Registration Open, Countdown Ring & Cash/Bonus Toggle](./screen_2_game_registration.jpg)

### Screen 4 — Winner Window Countdown & Celebratory Winning Cartela Reveal
![Screen 4 — Winner Window Countdown & Celebratory Winning Cartela Reveal](./screen_4_winner_reveal.jpg)

---

## 3. Complete Screen Blueprints (All Flows)

### A. Screen 3 — Live Bingo Arena (`LivePlay` Phase)
*Peak Moment Design: Immediate visual scanning of latest called ball + `1-Away` pulse + instant thumb-zone claim.*

```text
+------------------------------------------+
| [Logo] Hi, Amde   (•) [🔔3] [💬] [1,450] | <- Header
+------------------------------------------+
| Game #108 • LIVE     Prize: 2,400 ETB    | <- Collapsible Live Bar
| [ (G 51) ]  (B 12) (I 24) (N 38) (O 67)  | <- Latest Ball + Strip
| [75-Ball Board]      [Rule: 2 Lines ▦]   |
+------------------------------------------+
| 🔥 1 Away from BINGO! — Card #12         | <- Urgent Near-Win Pill
+------------------------------------------+
|  Cartela #12        [Smart | Lines | Man]|
|  +----+----+----+----+----+              |
|  | B  | I  | N  | G  | O  |              |
|  +----+----+----+----+----+              |
|  | 04 |*18*| 33 | 49 | 62 |  * = Gold    |
|  | 12 | 24 |*38*| 51 | 67 |      Dabber  |
|  | 09 | 21 |FREE|*54*| 71 |              |
|  | 14 |*29*| 41 | 58 | 64 |              |
|  | 02 | 19 | 35 |*47*| 74 |              |
|  +----+----+----+----+----+              |
+------------------------------------------+
|  [        ⚡ CLAIM BINGO! ⚡         ]   | <- Thumb-Zone Peak CTA
+------------------------------------------+
|  Cartelas | [Play] | Wallet | Champ | Set|
+------------------------------------------+
```

### B. Screen 5 — Wallet Overview & Smart SMS Deposit
*Trust & Clarity Design: Separate Available Cash vs Hold vs Bonus/Tickets, dynamic merchant copy, and one-tap SMS parsing.*

```text
+------------------------------------------+
|  ←  Wallet & Deposit                     |
+------------------------------------------+
|  Available Cash                          |
|  1,450.00 ETB            ✓ Verified      |
|  +------------+------------+-----------+ |
|  | Hold: 40   | Bonus: 6   | Big: 2 Tix| |
|  +------------+------------+-----------+ |
|  [   + Deposit   ]  [    Withdraw     ]  |
+------------------------------------------+
|  Cashback Progress: 3 / 5 cartelas (+1)  | <- Registration Cashback
+------------------------------------------+
|  Deposit Provider                        |
|  [Telebirr*] [CBE Birr] [Awash] [BOA]    |
|  Send to: 0912345678 (Friends Bingo) [📋]|
|  [ 📋 Paste Confirmation SMS ]           |
|  ✓ Detected: 500 ETB • Ref: BH8291KL     | <- Smart SMS Feedback
|  [      Verify & Credit Account       ]  | <- Thumb-Zone CTA
+------------------------------------------+
|  Ledgers: Transactions | Deposits | W/D  |
+------------------------------------------+
```

### C. Screen 6 — Profile, Settings & Notifications Hub
*Clean Separation: Profile owns Identity/Security/History; Settings owns Preferences/Features/Support.*

```text
+------------------------------------------+
|  Settings & Hub           [🔔 3]  [💬 1] |
+------------------------------------------+
|  +------------------------------------+  |
|  | [🦁] Amdework T.          Profile ›|  |
|  |      +251 912 345 678  ✓ Active    |  |
|  +------------------------------------+  |
|  PREFERENCES                             |
|  🔔 Notifications       (Push: Reg)   ›  |
|  🔊 Sound & Haptics     (All On)      ›  |
|  ✨ Auto-Mark           [  ON  ]         | <- Synced Feature Toggle
|  ⚡ Auto-Bingo          [  OFF ]         |
|  🎨 Dabber Color        [Gold ●]         |
|  🌐 Language            English / አማ  ›  |
|  🌙 Theme               Dark Obsidian ›  |
+------------------------------------------+
|  SECURITY & ACTIVITY                     |
|  🔑 Password & Telegram Link          ›  |
|  📱 Active Sessions (2 devices)       ›  |
|  🎮 Game History & Boards             ›  |
|  💬 Support, Feedback & FAQ           ›  |
|  📜 Terms & Conditions                ›  |
+------------------------------------------+
|  [             🚪 Log Out             ]  |
+------------------------------------------+
```

### D. Cartelas & 40+ Game Rules Pattern Browser (`/cartelas`)
- **Rule Filter Chips**: `All Rules` · `Lines` · `Shapes & Letters` · `Squares & Angles` · `Half & Full House`.
- **Rule Card Grid**: Compact 2-column cards, each rendering a live 5×5 miniature pattern matrix (`#F5C542` active cells + `#16A34A` FREE center) + localized rule name (`en`, `am`, `ti`, `om`).
- **Rule Detail Sheet**: Opens interactive multi-variant carousel (e.g., all 10 directions of `HALF_HOUSE_10_DIRECTIONS`, or all orientations of `BIG_H` / `BIG_N_OR_Z`) when tapped.

---

## 4. Micro-Interactions & Peak-End Polish

- **10s Cartela Reservation Ring**: Crisp radial SVG countdown on selected tile during single-card hold with haptic impact on lock and cancel.
- **Claim Verification State**: `CLAIM BINGO!` transitions smoothly into an inline `Checking Claim...` shimmer state (`checking` phase) rather than freezing or hiding controls.
- **Celebration Peak**: `WinnerDialog` triggers subtle gold confetti burst, plays `validBingo` chime (respecting `SoundPreferences`), highlights winning cells on the 5×5 grid, and leads directly into the **Next Round** countdown.
- **Accessibility & Telegram Integration**: `Telegram.WebApp.BackButton` bound on all sub-routes (`/wallet/*`, `/history`, `/notifications`, `/support`, `/settings/*`, `/profile/sessions`, `/play/big-game`), `prefers-reduced-motion` honored on pulse animations.
