# Architecture

Status: living document. Last reviewed 29 November 2026. For per-feature detail see `SESSION_CONTEXT.md`; for the reasons behind the main choices see `DECISIONS.md`.

## 1. System context

```
                      ┌────────────────────────────────────────────┐
   Browser / PWA      │  React 19 SPA (Vite build, served by Vercel)│
                      │                                              │
                      │   screens ──► contexts ──► FinanceDatabase   │
                      │                              │               │
                      │                    in-memory SQLite (sql.js) │
                      └───────────────┬──────────────────────────────┘
                                      │ HTTPS (supabase-js)
                  ┌───────────────────┴───────────────────┐
                  │ Supabase                              │
                  │  Auth (email + password, Google)      │
                  │  Postgres + row-level security        │
                  │  RPC: finance_load_snapshot,          │
                  │       finance_apply_changes,          │
                  │       finance_delete_account          │
                  └───────────────────────────────────────┘
   Optional: Google Tag Manager / Analytics (only after the user opts in)
```

- **Source of truth:** Supabase Postgres. Every row has a `user_id`; row-level security and security-definer functions restrict each account to its own rows.
- **Working copy:** the browser holds the signed-in user's whole dataset in an in-memory SQLite database (sql.js). It is rebuilt from the server on every load and is never stored on the device, so finance data needs the network.
- **Hosting:** the static app on Vercel; a GitHub Action deploys on merge to `main`.

## 2. Technology

| Area | Choice |
|---|---|
| UI | React 19, TypeScript (strict), react-router |
| Build | Vite, `vite-plugin-pwa` (prompt-mode service worker), manual chunks for React and Supabase |
| Data | Supabase (Auth, Postgres, RPC), `sql.js` for the in-browser query layer, `papaparse` for CSV |
| Styling | Plain CSS in cascade layers; colour tokens as CSS variables; `lucide-react` icons |
| Tests | Vitest + Testing Library (unit, jsdom), Playwright (end to end) |
| Quality | oxlint, `tsc -b` strict |
| CI/CD | GitHub Actions: Checks on pull requests, Deploy on `main`; Vercel for hosting |

## 3. Layers and modules

```
src/domain/     No React, no database, no network. Pure functions and types.
src/data/       Everything that touches SQLite and Supabase. Imports domain.
src/app/        Wiring: routes, providers, hooks that connect data to React.
src/features/   Screens. Import app, components, domain, lib. Never import data/ internals.
src/components/ Shared presentational pieces.
src/lib/        Small utilities (theme, periods, dates, format, analytics, install).
```

Dependencies point inwards: features → app → data → domain. `domain/` knows nothing about the others.

### Domain (`src/domain/`)
- `models.ts` types and helpers (money parsing and formatting, category tree, account labels).
- `balances.ts` **the only balance rule** (`accountBalances`).
- `networth.ts` month-by-month net worth, built on `balances.ts`.
- `overview.ts`, `reports.ts` summaries and insights; `accounts-summary.ts`.
- `fd-payouts.ts` interest payout schedule and matching of received interest.
- `transaction-suggestions.ts` smart defaults for the add form.
- `validation.ts` every input rule, with user-facing messages.

### Data (`src/data/`)
- `finance-database.ts`: the `FinanceDatabase` class. Owns the SQLite connection, the **write queue**, backup/restore/delete and server refresh. Its public methods are thin: they validate, then run a command in the queue.
- `queries.ts`: every read. `commands.ts`: the SQL for every change (`write…` functions).
- `schema.ts`: DDL, default categories, integrity checks, seeding, legacy-backup upgrade.
- `cloud-sync.ts`: snapshot parsing and hydration, the row diff, `loadCloudSnapshot`, `saveCloudChanges`, `SyncConflictError`, and **`CLIENT_API_VERSION`**.
- `rows.ts`: row readers, `queryRows`, `newId`, `currentTime`.
- `transactions-csv.ts`, `encrypted-backup.ts` import/export formats.

### App (`src/app/`)
- `AppRoutes` (public routes, sign-in guard), `AppShell` (layout, in-app routes, the transaction dialog), `FinanceProvider` and `finance-context.ts`, `useAuthSession`, `useFinanceDatabase`, `navigation.ts`.

## 4. Data flow

### 4.1 Load
1. Sign in (Supabase Auth). `useFinanceDatabase` dynamically imports `finance-database` (so sql.js is only downloaded after sign-in).
2. `loadCloudSnapshot` calls `finance_load_snapshot`: all of the user's rows plus a `revision` number.
3. `FinanceDatabase.build` creates an in-memory SQLite database, applies `schema`, hydrates it, and checks integrity (`PRAGMA integrity_check`, foreign keys, schema version).
4. A brand-new account is seeded (Cash account, default categories) and saved. If another tab did the same first (a conflict), the load is retried once.

### 4.2 Read
Screens read through `useFinance()` (accounts, categories, deposits, snapshots, `allTransactions()`) or `useFinanceQuery(db => …)`. Reads are synchronous SQL over the in-memory database. A single global `revision` counter invalidates every query after any change.

### 4.3 Write
```
form → FinanceDatabase.saveX(input)
        validate (domain/validation)           ← throws user-facing errors
        enqueueWrite(db => writeX(db, input))  ← serialised, one at a time
           BEGIN IMMEDIATE … COMMIT (SQLite)
           diff old vs new rows → finance_apply_changes(expected_revision, changes, client_api_version)
           on any failure: roll back / restore the previous database
        runAction → refresh() → screens re-read
```
The queue guarantees writes never overlap. A failed server save restores the previous in-memory database, so the browser and the server do not drift.

### 4.4 Two devices and conflicts
- The server rejects a save whose `expected_revision` is behind (`FINANCE_CONFLICT`) → `SyncConflictError`. The database has already rolled back the local change and **reloads the latest snapshot**; `runAction` refreshes the screens and shows "changed on another device, make your change again". An open form keeps its values.
- `refreshFromServer()` (queued behind any save) reloads only when the server revision moved. `FinanceProvider` calls it when the tab becomes visible or the network returns, at most once a minute, and shows a short notice if anything changed.

### 4.5 Stale clients
`finance_apply_changes` refuses a save whose `client_api_version` is below the SQL's minimum (`FINANCE_OUTDATED`), so a cached old app can never null a column it does not know about. Raise `CLIENT_API_VERSION` and the SQL minimum together whenever a migration adds a column.

## 5. Money logic

All amounts are integer paise. `accountBalances(accounts, movements, deposits, asOf?)` is called by the accounts query (current balance, no `asOf`), the balance-snapshot query (balance as of the snapshot date) and `monthlyNetWorth` (month end). There is no balance SQL. `src/data/balances-agree.test.ts` checks the three agree on a mixed scenario. Change a rule there and everything follows.

## 6. Frontend architecture

**State.** No global store library. `FinanceContext` carries data and stable action functions (its value only changes when the data does); `NoticeContext` carries the banner message so a new message re-renders only the banner. Local UI state stays in the component. The open transaction form is stored with the path it opened on, so back and forward never leave a stray dialog.

**Routing.** `react-router`. Public: `/`, `/sign-in`, `/sign-up`, `/privacy`, `/terms`, `/support`. Everything else needs a session and redirects to `/sign-in` and back. In the installed app `/` goes straight to sign-in or the dashboard.

**Code splitting.** The landing and sign-in pages ship in a small entry chunk. `AppShell` and the database engine load after sign-in; Accounts, Reports and Settings load on first visit. React and Supabase are separate chunks. An `ErrorBoundary` wraps the app and each route; a chunk that cannot be fetched after a deploy shows a reload prompt and reloads once on `vite:preloadError`.

**Styling.** Cascade layers, weakest to strongest: `reset, base, shell, features, app, landing, motion`, declared once in `src/index.css`. Rules starting `.app-shell` live in the `app` layer and stay scoped to the signed-in app. Colours are role-named tokens (`--surface-*`, `--text-*`, `--border-*`) defined by each palette and mode (`theme-tokens.css`, `theme-aurora.css`); `public/theme-init.js` applies the theme before first paint because the CSP forbids inline scripts. See `DESIGN.md`.

**Dialogs.** `ModalDialog` makes the rest of the page `inert`, locks scroll, traps Tab, closes on Escape or backdrop, and restores focus.

## 7. Security

- Row-level security on every table; the functions are `security definer` and use `auth.uid()`. The client only holds the public anon key.
- Content-Security-Policy and other headers in `vercel.json` (no inline scripts, `frame-ancestors none`, `connect-src` limited to self, Supabase and Google Analytics).
- Passwords are handled by Supabase Auth; Google sign-in via OAuth (the app returns to `/`).
- CSV export escapes formula-looking cells; import strips the escape. Backups are AES-256-GCM encrypted with a user passphrase.
- Analytics: Tag Manager loads only after the user clicks Allow; only fixed screen paths are sent.
- Error and performance tracking: Sentry (`src/lib/monitoring.ts`), started only when `VITE_SENTRY_DSN` is set and loaded as its own chunk (awaited before the first render so the router can be wrapped). Always on when configured, so every event goes through `scrubEvent` and every trace span through `scrubSpan` (`src/lib/scrub.ts`): no user, request details, extra data, headers or breadcrumbs, no replay or interaction spans, amounts/account numbers/emails/long numbers masked in messages, URLs reduced to the path, spans keep only an attribute allow-list. Traces name page loads and screen changes by route and sample 10% in production. `ErrorBoundary` reports through `reportError`. Source maps are uploaded only when `SENTRY_AUTH_TOKEN` is set. The CSP allows the Sentry ingest hosts.
- Account deletion calls `finance_delete_account`, which deletes the auth user and cascades to all finance tables.

## 8. Testing strategy

| Layer | Tool | What it covers |
|---|---|---|
| Domain | Vitest | balances, net worth, validation, suggestions, periods, payouts |
| Data | Vitest + real SQLite + `fake-supabase` | persistence, conflicts, restore, close-deposit rules, CSV, cloud sync parsing |
| Components and pages | Vitest + Testing Library | forms, dialogs, pickers, provider behaviour, legal pages |
| End to end | Playwright against the production build with a fake Supabase | routing, every screen fits the width on desktop and phone, add-transaction flow, reports, keyboard and focus |
| Visual (local) | Playwright screenshots, `npm run e2e:visual` | compare any CSS change screen by screen, in both palettes, light and dark |

Nothing talks to a real Supabase project in tests. The SQL functions themselves are only exercised against a real project by hand.

## 9. Build, release, operations

- **Pull requests** run `.github/workflows/checks.yml` (lint, type check, unit tests, e2e). Enforcing it before merge is a repository branch-protection setting.
- **Merging to `main`** runs `.github/workflows/deploy-vercel.yml`: the same shared steps (`.github/actions/verify`), then `vercel deploy --prod` (Vercel builds remotely because the Supabase variables are Sensitive), then a GitHub release tagged `vYYYY.MM.DD-N`. The tag and commit show in the app footer.
- **Migrations** are applied by hand in the Supabase SQL editor after the app deploys (see the rule in `CLAUDE.md`).
- **Monitoring:** Sentry error reports (when configured, anonymous and scrubbed), opt-in page-view analytics, and the host dashboards. Configure alerts and a short retention in the Sentry project (README).

## 10. Known limits and technical debt

| Item | Impact | Next step |
|---|---|---|
| Whole snapshot on load and on refocus; each save re-reads and diffs every table | Fine for thousands to tens of thousands of rows; cost grows with history | Mutations report the rows they touched; paged loading; a revision-only RPC (needs a migration) |
| `useFinanceQuery` re-runs all queries on any change | Imperceptible today | Let queries declare the tables they read |
| Report code still named "expense" though it covers income; report filter state owned by the app shell | Confusing naming | Rename; scope the state to the reports route |
| No password reset | Users who forget a password and have no Google sign-in are locked out | Build the flow with Supabase Auth |
| Dev/CI cannot exercise the SQL functions | Server-side regressions found only by hand | A throwaway Supabase project or local Postgres in CI |

## 11. Recipes

**Add a field to a record** (for example a new column on `fixed_deposits`):
1. Migration SQL: column, update `finance_apply_changes` (the recordset column list!), raise the minimum client version.
2. Bump `CLIENT_API_VERSION` in `cloud-sync.ts`.
3. `schema.ts` DDL and `upgradeLegacyBackup`; the hydrate column list in `cloud-sync.ts`.
4. `models.ts` type, `rows.ts` reader, `queries.ts`, `commands.ts`, `validation.ts`.
5. Form and display. Tests at each layer. Tell the user to run the migration after deploy.

**Add a screen:** a folder in `src/features/`, a route in `AppShell` (lazy if it is not a first-screen), an entry in `navigation.ts`, styles in the matching `src/styles/` file (use the `.app-shell` prefix for in-app rules), an e2e layout check in `e2e/layout.e2e.ts`.

**Add a derived money figure:** put the rule in `src/domain/`, build it on `accountBalances`, add a test, and extend `balances-agree.test.ts` if it must match another screen.

**Add a palette:** a new CSS file defining every token for light and dark (copy `theme-aurora.css`), register it in `src/lib/theme.ts`, `public/theme-init.js` and `AppearancePanel`; `theme-css.test.ts` fails if a token is missing or unused.
