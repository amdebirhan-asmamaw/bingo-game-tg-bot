# Analysis: Turbopack panic
Date: 2026-08-06
Question: Why does repeatedly requesting `/{tenant}` return HTTP 200 but trigger an unexpected Turbopack panic, and how should it be fixed?

## Scan Report

Finding flow: 12 initial signals -> 7 relevant -> 7 verified

- **Critical:** The panic is inside Turbopack's loader-tree and HMR graph. The
  panic log begins with a missing `AppPageLoaderTree` cell and traces through
  `Project::hmr_version_state`, `VersionedContentMap`, asset emission, and
  endpoint output. It contains no application component stack. [code trace]
- **High:** Successful `GET /ahununu 200` responses coexist with the endpoint
  output panic. Rendering completes, and the failure occurs afterward in the
  HMR/output path. This establishes the failure boundary but not its trigger.
  [test behavior, code trace]
- **High:** The project runs Turbopack with no custom bundler configuration.
  `package.json:6` uses `next dev`, `package.json:20` pins Next `16.3.0`, and the
  generated build manifest contains Turbopack HMR assets. [code trace]
- **Medium:** `/ahununu` has one App Router leaf at
  `src/app/[tenant]/(workspace)/page.tsx`; no duplicate URL leaf or second app
  root was found. [code trace, generated state]
- **Medium:** The route loader tree changed substantially during the affected
  development-server lifetime, including moving the app root, deleting the old
  root page, and adding the dynamic route groups and special files. The timing
  overlaps the panic but is not independently causal. [git history, inference]
- **Medium:** A later development process generated a valid workspace-route
  manifest after the referenced panic log stopped growing. This supports a
  process-local or generated-state failure. [test behavior, generated state,
  inference]
- **Low:** No duplicate Next installation or dependency resolution split was
  found. The panic has no CSS, PostCSS, shadcn, TanStack, import-resolution,
  TypeScript, or user-code exception signature. [code trace, test behavior]
