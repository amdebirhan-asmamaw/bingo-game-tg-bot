# Company Business Suite design system

This document is the visual contract for the entire frontend. It applies to
routes, feature components, shared components, shadcn primitives, empty and
error states, charts, emails rendered by this app, and future modules. The
repository `AGENTS.md` contains the mandatory enforcement rules.

## Brand foundation

The product should feel calm, dependable, precise, and suitable for daily
business operations. Consistency has priority over decorative novelty.

| Foundation | Approved choice | Source of truth |
| --- | --- | --- |
| Primary brand | Company Blue `#1A56DB` | `--brand-600` |
| UI and headings | Geist Sans | `--font-geist-sans` |
| Code and technical values | Geist Mono | `--font-geist-mono` |
| Base radius | `0.625rem` | `--radius` |
| Icons | Lucide React | Existing icon dependency |

Raw brand values and theme mappings live only in `src/app/globals.css`.
Components consume named utilities; they do not redefine these foundations.

## Approved brand scale

Company Blue is the only chromatic brand family. The scale is available for
controlled illustration, data visualization, and deliberate brand accents.

| Token | Value | Typical use |
| --- | --- | --- |
| `brand-50` | `#EFF6FF` | Subtle selected or informational surface |
| `brand-100` | `#DBEAFE` | Soft emphasis surface |
| `brand-200` | `#BFDBFE` | Stronger subtle border |
| `brand-300` | `#93C5FD` | Dark-mode secondary accent |
| `brand-400` | `#60A5FA` | Dark-mode primary action |
| `brand-500` | `#3B82F6` | Focus ring and chart accent |
| `brand-600` | `#1A56DB` | Light-mode primary action and identity |
| `brand-700` | `#1E429F` | Hover or emphasized brand text |
| `brand-800` | `#1E3A8A` | Strong brand text |
| `brand-900` | `#172554` | Deep illustration tone |
| `brand-950` | `#0B1120` | Dark brand surface and foreground pairing |

Product components should use `primary`, `accent`, `ring`, or another semantic
token before using `brand-*`. Direct brand scale use is reserved for places
where the color represents the company identity rather than UI state.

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
