# Friends Bingo mini app design system

This document is the visual contract for the Telegram mini app. It applies to
routes, feature components, shared components, shadcn primitives, and empty,
error and status states. The repository `AGENTS.md` contains the mandatory
enforcement rules. It mirrors the Flutter app's warm casino palette
(`friends-bingo-mobile/lib/src/core/theme/app_branding.dart`).

## Brand foundation

The product should feel warm, lively and trustworthy: a real-money game table,
not a dashboard. Game state must always be readable at a glance.

| Foundation | Approved choice | Source of truth |
| --- | --- | --- |
| Page background | Warm parchment `#E8E2D8` | `--background` |
| Ink / headings | Deep purple `#2B0A57` | `--foreground` |
| Primary action | Royal purple `#4C1D95` | `--primary` |
| Prize / highlight | Gold `#D4A937` / `#F5C542` | `--gold`, `--gold-accent` |
| Raised / muted surfaces | `#F7F3EC` / `#DDD6CA` | `--surface-raised`, `--surface-muted` |
| UI and headings | Geist Sans + Noto Sans Ethiopic | `--font-sans` |
| Base radius | `0.75rem` | `--radius` |
| Icons | Lucide React | Existing icon dependency |

Raw values and theme mappings live only in `src/app/globals.css` (light and
dark). Components consume named utilities (`bg-card`, `bg-surface-raised`,
`text-muted-foreground`, …); they do not redefine these foundations.

## Game surfaces

Game UI is built from a small set of shared pieces. Reuse them instead of
re-styling balls, cards or banners locally.

| Piece | Where | Rule |
| --- | --- | --- |
| B-I-N-G-O column colours | `src/lib/theme/bingo-colors.ts` | The only column palette: B `#2196F3`, I `#E53935`, N `#43A047`, G `#8E24AA`, O `#FB8C00`. Balls, the caller board and card header pills all use it, so a ball always matches its column. |
| Called ball | `features/games/components/ui/bingo-ball.tsx` | Column-coloured sphere, letter over number; the latest ball gets the gold halo. |
| Cartela card | `features/cartelas/components/cartela-card.tsx` | Pure presentation. Cell priority: FREE (green) → completed pattern (gold) → one-away (rose pulse) → latest ball (gold) → marked (player's dabber colour) → called but unmarked (gold ring) → plain. Winner = gold border + WINNER pill; blocked = rose border + BLOCKED pill + reason. |
| BINGO claim pill | `features/claims/components/bingo-claim-pill.tsx` | One per card header. Glows only when the active rule is complete; shows a spinner while checking. Only a server `VALID` is ever celebrated. |
| Phase banner | `features/games/components/ui/phase-banner.tsx` | Every non-interactive phase (preparing, first ball, checking, finished, cancelled, spectating). Tones: `info` (purple), `warn` (amber), `danger` (rose). |
| Dabber colour | `src/lib/theme/use-selected-dabber.ts` | One shared store; never add per-card `storage` listeners. |

Countdowns use the server clock (`useServerNow`, `useSecondsUntil`) and
`tabular-nums`. Never announce a ticking countdown with `aria-live="polite"`.

## Semantic color contract

Semantic tokens preserve meaning across light and dark modes. Use the token
whose meaning matches the content, not the token whose current color looks
convenient.

| Meaning | Utilities | Use |
| --- | --- | --- |
| Page | `bg-background text-foreground` | Application canvas and normal text |
| Surface | `bg-card text-card-foreground` | Cards and raised containers |
| Primary | `bg-primary text-primary-foreground` | Main action and active identity |
| Secondary | `bg-secondary text-secondary-foreground` | Secondary actions |
| Muted | `bg-muted text-muted-foreground` | Supporting surfaces and metadata |
| Accent | `bg-accent text-accent-foreground` | Selection and subtle emphasis |
| Border | `border-border` | Standard separators and control outlines |
| Focus | `ring-ring` or shared focus variants | Keyboard focus indication |
| Information | `text-info`, `bg-info/10` | Informational status only |
| Success | `text-success`, `bg-success/10` | Confirmed successful status |
| Warning | `text-warning`, `bg-warning/10` | Attention without failure |
| Destructive | `text-destructive`, `bg-destructive` | Failure and destructive action |
| Overlay | `bg-overlay/10` | Modal and sheet backdrops |

Never use raw Tailwind palette utilities such as `blue-600`, `emerald-700`,
`red-500`, `text-white`, or `bg-black`. Never place hex, RGB, HSL, OKLCH, or
inline color declarations in components. A new semantic meaning requires a
paired light/dark token in `globals.css` and documentation here.

Do not communicate status with color alone. Pair it with text, an icon, or both.
Text and interactive states must meet WCAG AA contrast.

## Typography

Geist Sans is the only typeface for navigation, headings, body text, labels,
forms, buttons, tables, badges, and charts. Headings use the `font-heading`
token, which intentionally resolves to Geist Sans. Visual hierarchy comes from
size, weight, spacing, and content structure rather than a second font.

Use Geist Mono only for content that benefits from fixed character widths:

- Source code, commands, and keyboard shortcuts
- Record IDs, hashes, tokens, and technical identifiers
- Logs or aligned machine-generated values

Do not use Geist Mono for ordinary numbers, currency, navigation, headings, or
body copy. Do not add another local font, Google Font, font package, `font-serif`,
inline `font-family`, or arbitrary Tailwind font family.

### Type hierarchy

Prefer the typography already encoded in shared components. When composing a
new pattern, use this hierarchy:

| Role | Recommended classes |
| --- | --- |
| Page title | `text-2xl font-semibold tracking-tight` |
| Section title | `text-lg font-semibold tracking-tight` |
| Card title | Existing `CardTitle` styles |
| Body | `text-sm` or inherited base size |
| Supporting copy | `text-sm text-muted-foreground` |
| Metadata | `text-xs text-muted-foreground` |
| Technical value | `font-mono text-sm` |

Use sentence case for headings, labels, buttons, tabs, errors, tooltips, and
table columns. Avoid all caps except for a recognized acronym.

## Spacing, layout, and density

Use the standard Tailwind spacing scale and the layouts exposed by shared
components. Prefer consistent page rhythm over local pixel matching.

- Use `PageHeader` for page title, description, and page actions.
- Use a four-unit base rhythm for ordinary gaps and padding.
- Use `gap-2` for tightly related controls, `gap-4` for component groups, and
  `gap-6` for major page sections.
- Use `p-4`, `p-6`, or the existing shared container spacing for surfaces.
- Keep content inside the workspace shell responsive from mobile upward.
- Avoid fixed widths unless required for a control or readable content measure.
- Do not create negative spacing to compensate for the wrong component owner.

## Radius, border, and elevation

The shared radius scale derives from `--radius`. Use the radius already supplied
by a shadcn or shared component. New standalone surfaces normally use
`rounded-sm` or `rounded-xs` (do not use `md`, `lg`, `xl`, etc). Controls use their existing primitive radius, constrained to `xs`, `sm`, or `full`.

Use `border-border` for structure. Elevation should be quiet: prefer borders and
surface contrast, then `shadow-sm` or the shadow built into a shared component.
Large shadows are reserved for dialogs, menus, and authentication surfaces.
Do not add colored shadows or custom shadow values.

## Components and variants

Reuse follows this order:

1. A primitive in `src/components/ui`
2. An application pattern in `src/components/shared`
3. A dashboard component in `src/components/dashboard`
4. A domain component in `src/features/<feature>/components`

Do not copy a primitive into a feature to change its appearance. Add a named,
typed variant when the semantic behavior is reusable. A variant name describes
meaning, such as `destructive` or `compact`, rather than a raw color or size.

`StatusBadge` is the status presentation contract. `DataTable` is the only data
table. `PageHeader`, `EmptyState`, `LoadingState`, and `ErrorState` provide
consistent page feedback. Extend these components instead of recreating their
markup and styling.

## Forms and interaction

- Every input has a persistent accessible label.
- Required, optional, helper, and validation text use consistent wording.
- Validation appears near the invalid control and is announced to assistive
  technology.
- The primary submit action uses the primary button variant.
- Destructive actions use the destructive variant and require confirmation when
  loss is difficult to reverse.
- Disable repeated submission while a mutation is pending.
- Icon-only controls include an accessible name and visible tooltip where useful.
- Keyboard focus remains visible; never remove an outline without an equivalent.
- Touch targets should be at least 40 by 40 CSS pixels where layout permits.

## Loading, empty, error, and status states

Every data surface accounts for these states before it is considered complete:

- Loading preserves the approximate layout and communicates progress.
- Empty explains why no content exists and offers the next relevant action.
- Error explains what failed in safe language and offers retry or recovery.
- Permission denial is distinct from not found and unexpected error.
- Success feedback confirms mutations without interrupting the user's flow.

Use shared state components and semantic status tokens. Do not invent a new
illustration style, alert palette, or loading treatment inside a feature.

## Tables and data visualization

All lists use the shared `DataTable`. Columns use sentence case, align repeated
numeric values consistently, and keep row actions in a predictable final
column. Filters, sorting, search, and pagination remain usable by keyboard and
on small screens.

Charts use `chart-1` through `chart-5` in order. Status colors may be used only
when the data has the same semantic meaning. A chart must not depend on color
alone; include labels, legends, values, or patterns.

## Dark mode

Components receive dark mode through semantic variables. Do not add a separate
raw `dark:` palette to repair contrast. If a semantic token fails in dark mode,
fix its paired value in `globals.css` so every consumer improves together.

Images, logos, and charts must remain legible on both themes. Use borders or
approved surfaces when an asset has insufficient edge contrast.

## Automated enforcement

Run:

```bash
pnpm check:design
```

The checker scans source files and rejects:

- Raw Tailwind palette utilities, including black and white
- Hex and functional color literals outside the token file
- Inline color style properties
- Serif and arbitrary font utilities
- Unapproved border radius utilities (anything larger than `sm`, like `md`, `lg`, `xl`)

The check runs automatically inside `pnpm lint` and before `pnpm build`. It is a
guardrail, not a substitute for visual review, responsive testing, keyboard
testing, or contrast validation.

## Rule of thumb for visual changes

Before adding a style:

1. Identify the semantic purpose of the element.
2. Reuse an existing component or named variant.
3. Use semantic color and typography tokens.
4. Verify light, dark, mobile, keyboard, loading, empty, and error behavior.
5. Promote repeated patterns to shared ownership after the second real use.
6. Update this document and the token source together for a new system decision.
7. Run `pnpm lint` as the single UI verification before handoff.
