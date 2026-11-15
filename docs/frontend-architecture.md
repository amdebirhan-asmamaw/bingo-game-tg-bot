# Frontend architecture and development guide

This is the canonical implementation map for Company Business Suite. Mandatory
rules are enforced by the repository root `AGENTS.md`. Visual implementation is
defined in `docs/design-system.md`.

## Core decisions

- The application is a unified dashboard.
- `src/app` owns URLs and Next.js route conventions only.
- Components, features, providers, and libraries live outside `src/app`.
- `(auth)` and `(protected)` route groups organize routes without changing URLs.
- Each feature has one TanStack Query file.
- The whole application uses one shared `DataTable` implementation.
- Server Components own initial composition; Client Components own only the
  interaction that requires browser state.

## Canonical project tree

```text
company-business-suite-frontend-next/
|-- public/
|   |-- images/
|   `-- logo.svg
|-- src/
|   |-- app/
|   |   |-- globals.css
|   |   |-- layout.tsx                   # required root infrastructure
|   |   |-- global-error.tsx             # required root infrastructure
|   |   |-- not-found.tsx                # fallback
|   |   |-- (auth)/                      # unauthenticated routes
|   |   |   |-- login/page.tsx           # /login
|   |   |   `-- forgot-password/page.tsx # /forgot-password
|   |   `-- (protected)/                 # authenticated application
|   |       |-- layout.tsx                # mounts AppShell
|   |       |-- loading.tsx
|   |       |-- error.tsx
|   |       |-- page.tsx                  # / (Dashboard)
|   |-- components/
|   |   |-- ui/                           # shadcn/Base UI primitives
|   |   |-- shared/                       # cross-feature product patterns
|   |   |   |-- data-table/              # only application data table
|   |   |   |-- page-container.tsx
|   |   |   |-- page-header.tsx
|   |   |   |-- empty-state.tsx
|   |   |   |-- loading-state.tsx
|   |   |   |-- error-state.tsx
|   |   |   `-- status-badge.tsx
|   |   `-- dashboard/                    # dashboard shell and navigation UI
|   |       |-- app-shell.tsx
|   |       |-- app-breadcrumbs.tsx
|   |       |-- app-overview.tsx
|   |       `-- app-user-dropdown.tsx
|   |-- features/
|   |   `-- auth/                         # complete reference feature
|   |       |-- components/
|   |       |   |-- auth-card.tsx
|   |       |   |-- auth-form.tsx
|   |       |   |-- auth-password-field.tsx
|   |       |   |-- auth-actions.tsx
|   |       |   `-- auth-error-alert.tsx
|   |       |-- auth.api.ts
|   |       |-- auth.queries.ts
|   |       |-- auth.server.ts
|   |       |-- auth.schema.ts
|   |       |-- auth.types.ts
|   |       `-- index.ts
|   |-- providers/
|   |   `-- app-providers.tsx
|   |-- hooks/
|   |-- lib/
|   |   |-- api/
|   |   `-- tanstack-query/
|   `-- types/
|-- AGENTS.md
|-- components.json
|-- docs/
|   |-- design-system.md
|   `-- frontend-architecture.md
|-- eslint.config.mjs
|-- next.config.ts
|-- package.json
|-- scripts/
|   `-- check-design-system.mjs
`-- tsconfig.json
```

## Intended application flow

Requests branch into separate security planes below the root layout:

```text
browser request
        |
        v
root layout: fonts, metadata, global CSS
        |
        +--> /login: unauthenticated
        |
        `--> /*: authenticated -> AppShell
                                 |
                                 v
                         thin route page
                                 |
                                 v
                       feature server loader
                                 |
                                 v
                            backend API
```

## Route boundary

The route tree contains only folders that describe URLs or layouts and these
Next.js convention files where appropriate:

```text
page.tsx
layout.tsx
loading.tsx
error.tsx
not-found.tsx
route.ts
template.tsx
default.tsx
```

Do not create `_components`, `_features`, `_lib`, or `_providers` under
`src/app`. Route files validate route input, call server feature APIs, and
compose exports from top-level source modules.

## Shared code ownership

| Location                            | Owns                                            |
| ----------------------------------- | ----------------------------------------------- |
| `src/components/ui`                 | Low-level shadcn/Base UI primitives             |
| `src/components/shared`             | Reusable application patterns                   |
| `src/components/dashboard`          | App shell, headers, navigation, and core layout |
| `src/features/<feature>/components` | Domain-specific UI and workflows                |
| `src/providers`                     | Application React context providers             |

## Dependency direction

```text
app route
   |
   v
feature --------> dashboard/shared component --------> UI primitive
   |                       |                              |
   v                       v                              v
feature api/query     provider or hook                  lib
   |
   v
backend API
```

Dependencies only point down. `components`, `providers`, `hooks`, `lib`, and
`types` never import a feature. Features never import another feature's internal
files.

## Tables and list pages

Every business list uses `DataTable` from `@/components/shared/data-table`.
Feature code owns column definitions, typed cell renderers, filters, and row
actions. The shared table owns table markup, sorting controls, pagination,
loading rows, and the empty state.
