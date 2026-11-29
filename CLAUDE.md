# Ledgerly

Ledgerly is a private, cloud-backed personal finance PWA for people in India (amounts in INR): transactions, savings accounts, fixed deposits, categories, reports, net worth. React 19 + TypeScript + Vite; data lives in Supabase Postgres and is loaded into an in-memory SQLite (sql.js) in the browser. It is open source (MIT) and deployed to Vercel on every merge to `main`.

This file is the entry point. It is short on purpose: read the linked document when the task touches that area.

## Commands

```bash
npm run dev         # Vite dev server on :5173 (needs SB_URL and SB_ANON_KEY in .env.local)
npm run typecheck   # tsc -b, strict
npm run lint        # oxlint
npm test            # Vitest (node; jsdom for files marked "@vitest-environment jsdom")
npm run e2e         # Playwright, production build + fake Supabase, desktop and phone
npm run build       # typecheck + production build
npm run e2e:visual:update   # local only: take screenshots from the current code
npm run e2e:visual          # local only: compare against them (use for any CSS work)
```

Before opening a pull request, all of `typecheck`, `lint`, `test`, `e2e` and `build` must pass. `/verify` runs them.

## Where things are

```
src/domain/       pure logic: models, balances, net worth, reports, validation, suggestions, FD payouts, periods
src/data/         FinanceDatabase (connection + write queue), queries, commands, schema, cloud-sync, rows
src/app/          AppShell, routes, FinanceProvider and contexts, auth session, navigation
src/features/     one folder per screen area (overview, transactions, reports, accounts, deposits, settings, ...)
src/components/   shared UI (ChoiceChips, ComboBox, ModalDialog, DateRangePicker, SegmentedControl, ...)
src/lib/          theme, period presets, dates, format, analytics, install
src/styles/       CSS by area, in cascade layers; src/theme-*.css = colour tokens
supabase/migrations/   SQL, run BY HAND in the Supabase SQL editor
e2e/              Playwright tests and the fake Supabase (e2e/support/fixtures.ts)
docs/             PRD, architecture, design system, decisions
```

## Rules that matter

**Money and data**
- Amounts are integer paise, never floats. `formatRupees` and `parseRupeesToPaise` are the only conversions.
- An account's balance is computed in ONE place: `accountBalances` in `src/domain/balances.ts`. Accounts, snapshots and net worth all call it. Never write balance SQL or a second formula.
- All reads are in `src/data/queries.ts`, all writes in `src/data/commands.ts` (run inside the write queue of `FinanceDatabase`), input rules in `src/domain/validation.ts`. Add a field in all three, plus `schema.ts`, `cloud-sync.ts` (the column lists) and the SQL.
- **Migrations:** a migration that adds a column must also bump `CLIENT_API_VERSION` (in `cloud-sync.ts`) and the minimum in the SQL function, so a stale cached app cannot overwrite the column. Order: deploy the app first, then the user runs the migration. Never run SQL against the real project yourself; tell the user which file to run and call it out in the PR.
- Never create, edit or delete data in the user's real account, and never test account deletion on it.

**Secrets and privacy**
- Never read, print, copy or commit `.env*` values, backups, CSV exports or auth tokens (the settings deny reading them). The Supabase anon key is public by design; a service-role key must never appear in frontend code.
- The repository is public. No personal emails, names or private details in code, docs, commits or PR text.
- Error reports and performance traces (Sentry) are always on when a DSN is set, so nothing financial may ever reach them: `src/lib/scrub.ts` (`scrubEvent` for errors, `scrubSpan` for trace spans, an attribute allow-list) is the guard (tested). Spans are streamed, so scrub in `beforeSendSpan`, not `beforeSendTransaction`. Do not set span attributes from user data. Never put amounts, names, emails or descriptions in an error message you throw or log, report caught errors through `reportError` (`src/lib/report-error.ts`), and never import `@sentry/react` outside `src/lib/monitoring.ts`.
- `src/features/legal/content.ts` (Privacy, Terms, Support) must stay true to what the app does (analytics only after consent, what is stored, deletion). A test guards the main facts and that no email or phone number appears.

**Frontend**
- State: `useFinance()` (data + actions; changes only with the data), `useNotice()` (banner message), `useFinance().allTransactions()` for the full list. Do not put the notice back into the data context.
- Dates: call `todayIso()`; never cache "today" in a module constant.
- CSS: styles live in cascade layers (`reset, base, shell, features, app, landing, motion`). In-app overrides use the `.app-shell` prefix and sit in the `app` layer. A later layer beats an earlier one whatever the selector, so a feature rule that must beat an in-app rule needs the prefix too. No `!important` (only the reduced-motion block and the datalist arrow). No raw hex in component CSS: use the role tokens (`--surface-*`, `--text-*`, `--border-*`). Every palette and mode must define every token (a test checks).
- Accessibility baseline: 44px touch targets on phones, visible focus, `prefers-reduced-motion` honoured, dialogs use `ModalDialog` (inert page, focus trap, Escape, focus restore), contrast tests for Aurora.
- The private app, Accounts, Reports, Settings and the database engine (sql.js) are lazy-loaded. Do not import `FinanceDatabase` statically from anything the landing or sign-in pages load.

**Tests**
- Unit tests use a real in-memory SQLite with `src/test-support/fake-supabase.ts`; e2e tests answer every Supabase call themselves. Nothing may hit a real Supabase project.
- Playwright specs are named `*.e2e.ts` (so Vitest ignores them). The e2e clock is fixed to 29 Nov 2026 10:00 IST.
- A bug fix gets a test that fails without the fix.

## Workflow with this repository

- One branch and one pull request per change. Do not stack unless the changes depend on each other.
- Merging to `main` deploys to production and creates a release tag (`vYYYY.MM.DD-N`). Merge only when the user asks, after the pull request's Checks have passed.
- Say what was not tested (real devices, real Supabase, Google sign-in, iOS keyboard) instead of implying it was.
- After merging, the user usually asks for merged branches to be deleted (local and remote). Leave a parked branch alone.
- Follow the commit and pull-request attribution instructions given by the environment.

## Documentation map

| Read | When |
|---|---|
| `docs/PRD.md` | scope, who it is for, business rules, what is shipped and planned |
| `docs/ARCHITECTURE.md` | data flow, sync and conflicts, module map, CI/CD, scale limits, "how to add X" recipes |
| `docs/DESIGN.md` | palettes, tokens, components, motion, accessibility, copy tone |
| `docs/DECISIONS.md` | why things are the way they are (read before reversing a decision) |
| `SESSION_CONTEXT.md` | detailed per-feature implementation notes (long; search it, do not read it end to end) |
| `README.md` | setup, Supabase and Vercel configuration, security settings |
| `PLAN.md` | the original plan and data model (historical) |

When you change behaviour, update the relevant document in the same pull request (at least `SESSION_CONTEXT.md`, and `docs/` when it changes scope, architecture or design).

## Gotchas

- Supabase must expose the `public` schema; PostgREST error `PGRST002` means it does not (then `NOTIFY pgrst, 'reload schema';`).
- The CSP in `vercel.json` forbids inline scripts: theme and palette are applied before first paint by the external `public/theme-init.js`. New third-party hosts must be added to `connect-src`.
- Production builds happen on Vercel (the secrets are Sensitive), not in GitHub Actions. The `verify` steps run in both the pull-request Checks workflow and the deploy workflow (`.github/actions/verify`).
- The app downloads the whole snapshot on load and on refocus; there is no cheap "revision only" call yet (adding one needs a migration).
- Names in the report code still say "expense" (`useExpenseReport`, `getExpenseReportTransactions`) although reports also cover income.
