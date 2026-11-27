# Splitr — Effortless Expense Sharing

**Live App:** [https://splitr.arnabroydevx.com/](https://splitr.arnabroydevx.com/)

**Splitr** is a mobile-first shared expense web app and Progressive Web App (PWA) built for friends, roommates, couples, and travel groups. It replaces messy spreadsheets, chat threads, and mental math with one clear place to track shared bills, see who owes whom, and settle up quickly.

---

## About the Product

When several people pay for flights, groceries, dinners, or household rent, keeping track of who paid and how costs were split gets confusing fast. Splitr keeps every shared expense transparent from day one:

- **Instant Clarity on Your Dashboard**: View your **Total Balance**, **You Are Owed**, and **You Owe** totals right away, along with your 5 most recent transactions.
- **Groups _and_ 1-on-1 Friends**: Create dedicated groups for trips, apartments, or clubs, or log direct expenses with friends outside any group—including searching and adding a new friend inline right inside the expense dialog.
- **Flexible Splitting**: Split bills equally (`EQUAL`), by exact amounts (`EXACT`), or by custom percentages (`PERCENTAGE` totaling `100.00%`) across all members or a selected subset.
- **Built-in Debt Simplification & Settle Up**: Automatically reduces tangled group balances down to the fewest transfers needed, with pre-filled **Settle Up** suggestions, partial or full payment recording, and optional payment notes.
- **Travel-Ready Multi-Currency Support**: Record expenses in `USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`, `SGD`, `JPY`, `CHF`, `AED`, `NZD`, or `SEK`, and set your preferred default currency in **My Account**.
- **Full Activity History (`/activity`)**: Review all shared expenses and recorded settlements across every group and friend with `All`, `Expenses`, and `Settlements` filters and infinite scroll.
- **Offline Ready (PWA)**: Install Splitr to your home screen and keep drafting expenses even when connectivity drops—drafts save cleanly to IndexedDB on your device and sync automatically once back online.

---

## Everyday Use Cases

- **Group Trips & Vacations**: Track hotels, flights, cabs, and dining across currencies (`SGD`, `JPY`, `EUR`, `USD`) and settle up cleanly at the end of the trip.
- **Roommates & Shared Homes**: Keep ongoing track of rent, groceries, utilities, and shared household supplies without losing track of partial reimbursements.
- **Dinners, Nights Out & Events**: Split shared checks evenly, enter exact dish amounts, or allocate custom percentages in seconds.
- **Direct 1-on-1 IOUs**: Quickly log coffee runs, rideshares, or concert tickets between two friends outside any group.

---

## Product Walkthrough

### 1. Dashboard Overview (`/`)

- Summarizes **Total Balance**, **You Are Owed**, and **You Owe** across all groups and direct friends.
- Quick-access **Add Expense** and **Create Group** actions in the header.
- **Recent Activity** feed showing the latest 5 entries with a direct link to `/activity`.

### 2. Logging & Editing Expenses

- Switch between **Group** and **Friend** targets, or use **Add new friend** inline without leaving the dialog.
- Compound currency + amount input supporting 12 currencies with zero layout shift, category selector, payer selector, and custom calendar date picker.
- Expandable expense cards showing split breakdowns plus **Edit** and **Delete** controls for creators/payers.

### 3. Groups & Shared Roles (`/groups`)

- Manage trips and households with member avatars, net balance badges, **Expenses**, **Balances**, and **Members** tabs.
- Admins can batch-invite multiple users, promote/demote roles, and protect groups with sole-admin leave checks.

### 4. Friends (`/friends`)

- Search users by name, `@username`, or email to connect in one click, track net 1-on-1 balances, and settle up directly.

### 5. Simplified Debts & Settle Up

- Greedy cash-flow minimization computes the minimal transfer list in each group.
- **Settle Up** pre-fills payer, recipient, and suggested amount while supporting party swap, partial settlements, and payment notes (`Venmo`, `Cash`, `PayNow`, etc.).

### 6. My Account (`/profile`)

- Update Full Name, unique `@username`, City, Occupation, Bio, Preferred Currency, theme (**Dark / Light mode**), and account password.

---

## Architecture & Project Structure

The backend follows a layered Next.js App Router architecture (**Server Actions → Services → DAOs → Supabase Postgres/RLS**, backed by **Zod DTOs** and pure integer-cent math libraries):

```text
.
├── app/                              # Routes, layouts, auth API handlers, manifest & /offline
│   ├── (auth)/                       # /login, /register
│   ├── (dashboard)/                  # /, /groups, /groups/[groupId], /friends, /activity, /profile
│   ├── api/auth/                     # /api/auth/session, /api/auth/refresh
│   ├── offline/                      # Self-contained offline fallback UI
│   └── manifest.ts                   # Web App Manifest (/manifest.webmanifest)
├── actions/                          # Next.js Server Actions (controller boundary)
├── server/
│   ├── dtos/                         # Zod validation schemas & input DTOs
│   ├── services/                     # Business logic, permissions & orchestration
│   └── daos/                         # PostgREST / RPC data-access layer
├── components/                       # UI primitives (Radix UI + CSS Modules), dialogs, PWA UI
├── lib/
│   ├── algorithms/                   # Pure split-calculator & debt-simplifier (+ unit tests)
│   ├── auth/                         # JWT cookie helpers & cached RSC auth context
│   ├── constants/                    # Supported multi-currency catalog
│   ├── offline/                      # IndexedDB offline expense queue
│   ├── store/                        # Zustand expense draft state
│   └── supabase/                     # Server, browser, and middleware clients
├── public/                           # Static SVGs, branded PNG PWA icons, and sw.js
└── e2e/                              # Playwright E2E test suite (01–06)
```

---

## Tech Stack

| Layer               | Technology                                                                                     |
| :------------------ | :--------------------------------------------------------------------------------------------- |
| Framework & Runtime | Next.js `16.4.6` (App Router, Turbopack), React `19.3.0`, TypeScript `5`                       |
| UI & Styling        | Radix UI (`dialog`, `tabs`, `popover`, `dropdown-menu`, `avatar`), CSS Modules, `lucide-react` |
| State & Validation  | Zustand `5.1.0`, Zod `4.6.7`                                                                   |
| Backend & Database  | Supabase (`@supabase/supabase-js` `2.109.0`, `@supabase/ssr` `0.12.7`), PostgreSQL + RLS       |
| Offline / PWA       | Native Service Worker (`public/sw.js`), Web App Manifest (`app/manifest.ts`), IndexedDB        |
| Testing & Quality   | `tsx` + Node test runner (`node --test`), Playwright `1.65.1`, ESLint `9`, Prettier `3.10.1`   |

---

## Getting Started

### Environment Variables

Create `.env.local` in the project root with your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

_(Optional: set `AUTH_JWT_SECRET` for signing `splitr_id_token`; a deterministic local fallback is derived if omitted in development.)_

For Vercel deployment, configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `AUTH_JWT_SECRET` in Project Environment Variables.

### Run Locally

```bash
npm install

# Development server (http://localhost:3000)
npm run dev

# Production build & server (recommended for Service Worker & Lighthouse verification)
npm run build && npm run start
```

---

## Scripts & Verification

| Script                   | Purpose                                                           |
| :----------------------- | :---------------------------------------------------------------- |
| `npm run dev`            | Start Next.js development server on `localhost:3000`              |
| `npm run build`          | Build production Turbopack bundle                                 |
| `npm run start`          | Start production Next.js server                                   |
| `npm run lint`           | Run ESLint                                                        |
| `npm run format`         | Format codebase with Prettier                                     |
| `npm run format:check`   | Verify Prettier formatting                                        |
| `npm run test:unit`      | Run algorithm unit tests (`split-calculator` & `debt-simplifier`) |
| `npm run test:e2e`       | Run Playwright E2E suite (`e2e/01`–`e2e/06`)                      |
| `npm run test:e2e:watch` | Run Playwright in headed mode (`SLOW_MO=200`)                     |
| `npm run test:e2e:ui`    | Open Playwright Test UI                                           |

### Code Quality & Test Commands

```bash
# Formatting, linting & TypeScript check
npm run format:check
npm run lint
./node_modules/.bin/tsc --noEmit

# Pure algorithm unit tests (14 assertions across split-calculator & debt-simplifier)
npm run test:unit

# End-to-end Playwright automation
npm run test:e2e
```

---

## Author

**Arnab Roy** — [LinkedIn](https://www.linkedin.com/in/arnab-roy-1907/)
