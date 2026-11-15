# Universal Dashboard & RBAC Starter Template — Architectural Design Spec

## 1. Context & Objective

The codebase at `dashboard-template-with-rbac` originated as a fork of an industry-specific logistics suite ("Ahununu Road"), retaining residual domain couplings (freight models, branch selectors, Ethiopian currency and telephone formats, and dead navigation routes) alongside incomplete dashboard features. 

The objective of this design is to complete the transformation of this repository into a clean, universal, production-ready **Dashboard & RBAC Starter Template** that can be cloned and deployed as the foundation for any enterprise web application.

---

## 2. Architecture & Design Principles

1. **Domain Agnosticism**: The core repository contains zero assumptions about business domain entities (no freight, no shipments, no single-country restrictions).
2. **Strict Architecture Boundaries**: Adhere to `AGENTS.md` and `docs/frontend-architecture.md`:
   - Features reside exclusively in `src/features/<feature>/`.
   - Feature structure: `.api.ts`, `.queries.ts`, `.schema.ts`, `.types.ts`, `components/`, and `index.ts`.
   - The shared table pattern (`@/components/shared/data-table`) is the single source of truth for all data tables.
   - Design tokens conform to `globals.css` (Company Blue `#1A56DB`, semantic CSS tokens, no ad-hoc Tailwind palette utility classes).
3. **Decoupled RBAC Matrix**: Roles, permissions, access gates, and navigation guards operate through universal permission identifiers (`USERS_*`, `ROLES_*`, `AUDIT_*`, `SYSTEM_*`, `*`). Adding project-specific permissions requires modifying a single enum catalogue.
4. **Resilient Data Strategy (Hybrid Live/Mock)**: The system dashboard provides an out-of-the-box experience with live backend connectivity to `/system/dashboard` and `/system/audit-logs`, falling back to realistic mock demo data when deployed against unpopulated or early-stage backends.

---

## 3. Subsystem Specifications

### 3.1. Pruning Residual Domain Baggage

#### 3.1.1. User Management & Dialog (`src/features/users`)
- **Action**: Remove the deleted import `import { useBranchesQuery } from "@/features/branches";` in `src/features/users/components/user-dialog.tsx`.
- **Form Schema**: Prune `branchId` from `src/features/users/users.schema.ts` and `src/features/users/users.types.ts`.
- **Fields**: Focus on core platform user fields: `firstName`, `fatherName`, `email`, `phone`, `password` (on create), `roles` (multi-select), and `accountStatus`.

#### 3.1.2. International Phone Input (`src/components/ui/phone-input.tsx`)
- **Package Integration**: Install and integrate `react-phone-number-input` (with flags bundle) or shadcn accessible country-selector pattern.
- **Behavior**:
  - Displays a clean country select dropdown with international dial codes (e.g. `+1`, `+44`, `+251`, `+971`, etc.).
  - Emits normalized E.164 phone format (`^\+[1-9]\d{1,14}$`).
- **Validation**: Update `src/lib/utils/phone.util.ts` and `src/features/users/users.schema.ts` to validate standard international E.164 phone strings instead of Ethiopian-only regex.

#### 3.1.3. Universal App Configuration (`src/config/app-config.ts`)
- Replace hardcoded "Ahununu Road" with configurable template variables:
  ```ts
  export const appConfig = {
    name: process.env.NEXT_PUBLIC_APP_NAME || "Admin Suite",
    company: process.env.NEXT_PUBLIC_COMPANY_NAME || "Acme Corp",
    description: process.env.NEXT_PUBLIC_APP_DESCRIPTION || "Enterprise RBAC Admin Template",
    timezone: process.env.NEXT_PUBLIC_APP_TIMEZONE || "UTC",
    currency: process.env.NEXT_PUBLIC_APP_CURRENCY || "USD",
  };
  ```

#### 3.1.4. Permission Catalogue (`src/lib/auth/permissions.ts`)
- Prune all deleted logistics keys (`SHIPMENTS_*`, `TRANSPORT_*`, `BRANCHES_*`, `VEHICLES_*`, `PAYMENTS_*`).
- Consolidate the base permission enum:
  - System Users: `users.view`, `users.create`, `users.update`, `users.status`, `users.delete`
  - Roles & Permissions: `roles.view`, `roles.create`, `roles.update`, `roles.delete`, `roles.assign`
  - Audit Trail: `audit.view`
  - System Operations: `system.dashboard.view`, `system.settings.view`, `system.settings.update`
  - Wildcard: `*`
- Export clean helper types and guidance on adding domain permissions.

#### 3.1.5. Clean Base Navigation (`src/config/nav-config.ts`)
- Remove all obsolete routes.
- Group template navigation:
  - **Overview**: Dashboard (`/`) — Permission: `system.dashboard.view` or public to authenticated users.
  - **Platform Administration**:
    - Users (`/platform/users`) — Permission: `users.view`
    - Roles & Permissions (`/platform/roles`) — Permission: `roles.view`
    - Audit Logs (`/platform/audit-logs`) — Permission: `audit.view`
  - **Account**:
    - Profile (`/profile`)
    - Settings (`/settings`)

---

### 3.2. System Overview Dashboard Component (`src/features/system-dashboard`)

#### 3.2.1. Component Architecture
Create `src/features/system-dashboard/components/system-overview.tsx` and re-export from `src/features/system-dashboard/index.ts`.
Wire `src/app/(protected)/page.tsx` to render `<SystemOverview />`.

#### 3.2.2. Visual & Structural Elements
1. **Header**:
   - Eyebrow: "Overview"
   - Title: "System Overview"
   - Description: "Real-time platform metrics, user access distribution, and security audit activity"
   - Actions: Quick buttons for "New User" (opens user dialog or links to `/platform/users`) and "View Audit Logs".
2. **KPI Summary Cards (4 Cards)**:
   - **Total Users**: Total registered user accounts with active vs pending breakdown.
   - **Active Roles**: Number of configured roles with custom vs system tags.
   - **Security Events (24h)**: Count of captured audit log actions.
   - **System Status**: Platform status ("Healthy" / "All services operational") with uptime indicators.
3. **Analytics & Trends Grid**:
   - **User Activity & Registrations**: Recharts AreaChart displaying monthly or 30-day user growth.
   - **Role Distribution**: Recharts Donut/PieChart showing distribution of users assigned to different roles.
4. **Live Activity Feed**:
   - Compact table or feed showing the latest 5 audit events from `useAuditLogsQuery`.
5. **Quick Access Operations Grid**:
   - 4 shortcut cards to `/platform/users`, `/platform/roles`, `/platform/audit-logs`, `/settings`.

#### 3.2.3. Data & Fallback Strategy
- The dashboard queries `useSystemDashboardQuery()` and `useAuditLogsQuery()`.
- If the endpoint returns successfully, data is bound directly to the cards and charts.
- If `/system/dashboard` is pending implementation on a new backend, realistic fallback data is seamlessly used with a subtle non-intrusive badge ("Demo Data Mode").

---

### 3.3. Verification & Documentation

1. **Static Analysis & Build Verification**:
   - Run `pnpm check:design` to confirm zero brand token regressions.
   - Run `tsc --noEmit` to confirm zero TypeScript compilation errors.
   - Run `pnpm lint` and `pnpm build` to confirm production build cleanliness.
2. **Template Documentation (`README.md`)**:
   - Project overview and tech stack.
   - Getting Started (installation, `.env.example`, running dev server).
   - Theming and Design System (adjusting brand color and typography).
   - RBAC Guide (adding permissions, creating roles, assigning permissions).
   - "How to Add a New Feature" step-by-step cookbook.
