# Universal Dashboard & RBAC Starter Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the repository into a decoupled, clean, production-ready Dashboard & RBAC Starter Template with international phone input, modular system metrics, and zero domain baggage.

**Architecture:** Purge residual logistics dependencies (`branches`, `shipments`, `freight`), adopt an international country code selector for phone inputs, consolidate permissions to core RBAC enums, and build a modern System Overview dashboard with Recharts trends, audit activity feed, and mock/live fallback resilience.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, TanStack Query, TanStack Table, Recharts, Tailwind CSS v4, shadcn/Base UI, react-phone-number-input, Zod, Phosphor Icons.

## Global Constraints

- App Router under `src/app` only; keep route files thin (composition only).
- Features adhere to `src/features/<feature>/` containing exactly one `<feature>.queries.ts`.
- `@/components/shared/data-table` is the only reusable table implementation.
- All colors must use semantic design tokens from `src/app/globals.css`; no Tailwind raw palette classes (`bg-blue-600`, `text-white`, etc.).
- Action buttons must show loading state and be disabled during mutation.
- `pnpm check:design` and `pnpm tsc --noEmit` must pass with 0 errors.

---

### Task 1: Prune Residual Domain Baggage from User Management

**Files:**
- Modify: `src/features/users/components/user-dialog.tsx`
- Modify: `src/features/users/users.schema.ts`
- Modify: `src/features/users/users.types.ts`

**Interfaces:**
- Consumes: `User`, `CreateUserInput`, `UpdateUserInput`, `useRolesQuery`
- Produces: Clean user creation/edit dialog without branch dependencies

- [ ] **Step 1: Update `users.schema.ts` to remove `branchId`**
Remove `branchId` from `createUserSchema`. Ensure fields are: `firstName`, `fatherName`, `grandFatherName` (optional), `email`, `phone`, `password`, `roles`.

- [ ] **Step 2: Update `users.types.ts`**
Remove `branch?: { id: string; name: string }` from the `User` interface or make it optional non-required metadata.

- [ ] **Step 3: Refactor `user-dialog.tsx`**
Remove `import { useBranchesQuery } from "@/features/branches";` and remove the Branch select field from the form. Keep all user fields, role checkboxes, validation, and error states intact.

- [ ] **Step 4: Type-check Task 1**
Run: `pnpm exec tsc --noEmit`
Verify that `user-dialog.tsx` has 0 errors remaining regarding `useBranchesQuery`.

---

### Task 2: International Phone Input with Country Code Selector

**Files:**
- Modify: `src/components/ui/phone-input.tsx`
- Modify: `src/lib/utils/phone.util.ts`
- Modify: `src/features/users/users.schema.ts`

**Interfaces:**
- Consumes: `react-phone-number-input` (installed), `isValidPhoneNumber`
- Produces: `<PhoneInput />` supporting country dropdown with flags and E.164 output

- [ ] **Step 1: Rewrite `src/lib/utils/phone.util.ts`**
Replace the Ethiopian-specific regex with universal international validation:
```ts
import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";

export const INVALID_PHONE_MESSAGE = "Enter a valid phone number with country code";

export const phoneSchema = z
  .string()
  .min(1, "Phone number is required")
  .refine((val) => {
    if (!val) return false;
    try {
      return isValidPhoneNumber(val);
    } catch {
      return false;
    }
  }, INVALID_PHONE_MESSAGE);
```

- [ ] **Step 2: Update `phone-input.tsx` with Country Selector**
Refactor `src/components/ui/phone-input.tsx` to wrap `react-phone-number-input`:
Render styled country selector and phone input adhering to `border-input`, `bg-transparent`, `text-foreground`, and `rounded-xs` design tokens. Support `value`, `onChange`, and `disabled`.

- [ ] **Step 3: Update `users.schema.ts` to use `phoneSchema`**
Replace `ethiopianPhoneSchema` import with `phoneSchema`.

- [ ] **Step 4: Verify phone input styling and design tokens**
Run: `node scripts/check-design-system.mjs`
Expected: Design system check passed.

---

### Task 3: Consolidate Permissions, App Config & Base Navigation

**Files:**
- Modify: `src/lib/auth/permissions.ts`
- Modify: `src/config/app-config.ts`
- Modify: `src/config/nav-config.ts`

**Interfaces:**
- Consumes: App configuration environment variables
- Produces: `Permissions` catalogue, `appConfig`, `appNavItems`

- [ ] **Step 1: Clean `permissions.ts`**
Prune all freight/logistics keys (`SHIPMENTS_*`, `TRANSPORT_*`, `BRANCHES_*`, `VEHICLES_*`, etc.). Retain:
`USERS_VIEW`, `USERS_CREATE`, `USERS_UPDATE`, `USERS_STATUS`, `USERS_DELETE`,
`ROLES_VIEW`, `ROLES_CREATE`, `ROLES_UPDATE`, `ROLES_DELETE`, `ROLES_ASSIGN`,
`AUDIT_VIEW`, `SYSTEM_DASHBOARD_VIEW`, `WILDCARD: "*"`.

- [ ] **Step 2: Update `app-config.ts`**
Support `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_APP_DESCRIPTION`, `NEXT_PUBLIC_APP_TIMEZONE`, `NEXT_PUBLIC_APP_CURRENCY` with neutral defaults ("Admin Suite", "Acme Corp").

- [ ] **Step 3: Streamline `nav-config.ts`**
Replace dead links with clean template navigation groups:
- **Overview**: Dashboard (`/`, `GaugeIcon`, `Permissions.SYSTEM_DASHBOARD_VIEW`)
- **Platform Administration**:
  - Users (`/platform/users`, `UsersIcon`, `Permissions.USERS_VIEW`)
  - Roles & Permissions (`/platform/roles`, `ShieldIcon`, `Permissions.ROLES_VIEW`)
  - Audit Logs (`/platform/audit-logs`, `ListChecksIcon`, `Permissions.AUDIT_VIEW`)
- **Account**:
  - Profile (`/profile`, `UserCircleIcon`)
  - Settings (`/settings`, `GearIcon` or `BriefcaseIcon`)

- [ ] **Step 4: Type-check Task 3**
Run: `pnpm exec tsc --noEmit`
Expected: Zero errors in `permissions.ts`, `app-config.ts`, and `nav-config.ts`.

---

### Task 4: Modern System Overview Dashboard (`src/features/system-dashboard`)

**Files:**
- Create: `src/features/system-dashboard/components/system-overview.tsx`
- Modify: `src/features/system-dashboard/system-dashboard.types.ts`
- Modify: `src/features/system-dashboard/index.ts`
- Modify: `src/app/(protected)/page.tsx`
- Remove: `src/components/dashboard/app-overview.tsx`

**Interfaces:**
- Consumes: `useSystemDashboardQuery`, `useAuditLogsQuery`
- Produces: `<SystemOverview />` component rendered at `/`

- [ ] **Step 1: Extend `system-dashboard.types.ts`**
Ensure `SystemDashboardSummary` supports platform metrics:
```ts
export type SystemDashboardSummary = {
  totalUsers: number;
  activeUsers: number;
  activeRoles: number;
  auditEventsCount: number;
  platformStatus: "HEALTHY" | "DEGRADED" | "MAINTENANCE";
};
```

- [ ] **Step 2: Build `system-overview.tsx`**
Create `src/features/system-dashboard/components/system-overview.tsx`:
- Header: Eyebrow "Overview", Title "System Overview", Description, Quick Action buttons.
- 4 Stat Cards: Total Users, Active Roles, Security Events, Platform Status.
- Recharts Charts: User activity 30-day area chart & Role distribution breakdown chart.
- Recent Audit Activity Table: Connected to `useAuditLogsQuery()` showing the latest events with badges for actions.
- Operations Quick Access Grid: 4 clickable shortcut cards to Users, Roles, Audit Logs, and Settings.
- Resilient Mock/Live Fallback: If `useSystemDashboardQuery` has not yet loaded or returns empty, seamlessly display realistic fallback metrics with a subtle "Demo Data" badge.

- [ ] **Step 3: Update `src/features/system-dashboard/index.ts`**
Export `SystemOverview`.

- [ ] **Step 4: Update `src/app/(protected)/page.tsx` and delete `app-overview.tsx`**
Wire `page.tsx` to render `<SystemOverview />` and remove `src/components/dashboard/app-overview.tsx`.

- [ ] **Step 5: Verify design tokens and type check**
Run: `node scripts/check-design-system.mjs && pnpm exec tsc --noEmit`
Expected: Both pass with 0 errors.

---

### Task 5: Final Quality Verification & Starter Template Documentation

**Files:**
- Modify: `README.md`
- Modify: `package.json`

**Interfaces:**
- Consumes: Complete project codebase
- Produces: Zero lint errors, successful production build, clear onboarding documentation

- [ ] **Step 1: Update `README.md`**
Provide a comprehensive Developer Guide:
- Architecture overview (App router, feature structure, one table rule).
- Quickstart setup instructions (`pnpm install`, `.env.example`, `pnpm dev`).
- Theming and Brand Color customization guide (`globals.css`).
- RBAC model guide (permissions catalogue, creating roles, assigning permissions).
- "How to Add a Feature in 3 Steps" walkthrough.

- [ ] **Step 2: Run Full Quality Suite**
Run:
1. `node scripts/check-design-system.mjs`
2. `pnpm exec tsc --noEmit`
3. `pnpm lint`
4. `pnpm build`

- [ ] **Step 3: Verify all gates pass**
All commands must exit with code 0.
