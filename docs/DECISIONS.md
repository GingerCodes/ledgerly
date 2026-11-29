# Decisions

A short log of the choices that shape Ledgerly, with the reason and the consequence, so they are not reversed by accident. Newest ideas go at the bottom. If you change one, add a new entry that supersedes it rather than editing history.

Format: **Decision** · why · what it means.

## Data and sync

**D1. Supabase Postgres is the source of truth; the browser holds an in-memory copy.**
Why: one place of record that works across devices, with managed auth and row-level security, and no server code to run. The in-memory copy gives real SQL (joins, aggregates, foreign keys) in the browser without a heavy local store.
Means: finance data needs the network; there is no offline mode; the whole dataset is downloaded on load.

**D2. SQLite (sql.js) is the query layer, never persisted on the device.**
Why: SQL is the natural way to filter, group and summarise money data; keeping it in memory avoids encrypted local storage, migration of on-device data, and stale-copy problems.
Means: loading cost grows with history (see the scale notes in `ARCHITECTURE.md`); sql.js is lazy-loaded after sign-in.

**D3. Saves send only changed rows, guarded by a revision number.**
Why: after each local change the app diffs old and new rows and sends the difference to `finance_apply_changes` with the revision it started from; the server rejects it if someone else saved first.
Means: no lost updates between devices. A rejected save rolls back locally and reloads the latest data (`SyncConflictError`). The diff itself re-reads every table, which is the first thing to optimise at large sizes.

**D4. `CLIENT_API_VERSION` guards against stale cached apps.**
Why: a service-worker-cached old build could save a record without a new column and silently null it.
Means: every migration that adds a column bumps the version in the app and the minimum in the SQL; deploy the app first, then run the migration.

**D5. Money is integer paise.** No floating point anywhere near amounts; one parse and one format function.

**D6. An account's balance has exactly one definition (`accountBalances`).**
Why: the Accounts page, balance snapshots and net worth used to compute it separately (two SQL queries and a TypeScript copy) and every new rule had to be written three times.
Means: balances are computed in the domain layer from a few small reads (not SQL aggregates); `balances-agree.test.ts` keeps the screens consistent; a very large history may need incremental loading (A1 in the review backlog).

**D7. Fixed-deposit principal is a balance rule, not a transaction.**
Why: a funded deposit moves money out of a savings account and back on closing; recording that as transactions would pollute income/expense reports.
Means: deposits appear in balances through `accountBalances`, not in the transaction list. A deposit with no funding account (backdated) never debits; on closing the user chooses whether the principal is added to an account (`principal_returned`).

## Product behaviour

**D8. Reports cover expenses or income, one at a time; transfers never appear.**
Why: a combined category breakdown mixes spending and earning and is confusing; the Overview already shows both side by side.

**D9. The transaction form is amount-first with chips, shown as a bottom sheet on phones.**
Why: entry speed is the main reason people abandon trackers. Defaults come from the user's own history (most-used categories, last account); the description is optional.
Means: the same dialog opens from every screen; suggestion rules are pure functions in `domain/transaction-suggestions.ts`.

**D10. Year view is a per-account setting (financial or calendar), default financial.** Indian users think in April-to-March years; the choice is saved with the account so it follows them across devices.

**D11. Quick report ranges end at today ("Year to date"), not at the end of the year.** A "this year" range would produce the same totals but divide the daily average over days that have not happened. Weeks run Monday to Sunday.

**D12. New accounts default to the Aurora palette; accounts created earlier keep Classic.** Matches the home page for sign-ups without surprising existing users. A saved choice always wins.

**D13. A family or shared dashboard was explored and set aside.**
Why: all data is per-user by design (RLS, whole-snapshot load, revision per user). Sharing needs a server-side family model, per-account share settings, and a way to combine categories across people: a different architecture, not a feature. Revisit only with a clear need.

## Frontend

**D14. Cascade layers instead of selector-length fights.** `reset, base, shell, features, app, landing, motion`. In-app overrides keep the `.app-shell` prefix and sit in `app`. Removes duplicated base/override styles and nearly all `!important`. A later layer beats an earlier one whatever the selector.

**D15. Colour tokens are named by role, and shades within a few percent are merged.** The old hex-named tokens lied once Aurora redefined them. Fewer tokens (163 to 58), tests that every token is defined and used.

**D16. No global state library.** Two contexts (data and actions; notice) plus local state are enough; the notice is separate so a message does not re-render every screen.

**D17. Charts are hand-built, no charting library.** The charts are simple (doughnut, bars, sparkline); a library would add weight and styling friction. They always accompany the numbers.

**D18. The installed PWA opens at sign-in or the dashboard, never the marketing page.** The service worker updates in prompt mode: the user chooses when to reload.

**D19. Heavy code loads on demand.** The landing and sign-in pages do not download the private app or sql.js; errors from a missing chunk after a deploy reload once.

## Quality and operations

**D20. Playwright end-to-end tests run the production build against a fake Supabase and gate every deploy and pull request.** No secrets and no real project; the clock is fixed. Visual comparison exists but is local only because screenshots depend on the machine's fonts.

**D21. One shared `verify` action for the pull-request Checks and the deploy.** They cannot drift apart. Production builds stay on Vercel because the Supabase variables are Sensitive.

**D22. Open source under MIT; support through GitHub Issues.**
Why: the code is public, so the licence should say what others may do; a public issue tracker avoids publishing a personal email.
Means: Terms separate the code licence from the hosted-service terms; issues are public, so the Support page warns not to post personal or financial details; there is no private channel yet.

**D23. Analytics are opt-in and carry only fixed screen paths.** Tag Manager does not load until the user clicks Allow; no names, emails, amounts or descriptions are ever sent.

**D24. Privacy, Terms and Support are plain pages in the app (content in `src/features/legal/content.ts`)** so they are versioned with the code and tested against the product's real behaviour.

**D25. Error tracking with Sentry, always on when configured, with strict scrubbing.**
Why: an app people entrust with their money must learn about crashes without users having to report them. Opt-in reporting would miss most errors; reports that could carry financial detail would break the privacy promise.
Means: the SDK starts only when a DSN is configured (so forks, tests and local runs send nothing) and loads as a separate chunk. Every event is scrubbed in `beforeSend` (no user, request data, breadcrumbs or extra data; amounts, account numbers, emails and long numbers masked; URLs reduced to the path); there are no traces and no replay. The Privacy Policy discloses it, and the Sentry project must have "Prevent Storing of IP Addresses" on. Tied to this: never put financial detail in an error message.

**D26. Performance tracing in Sentry: route-named page loads, screen changes and requests to our own services, 10% sampled, scrubbed by an attribute allow-list.**
Why: find slow screens and slow requests as the product scales. The default SDK payload is wide (script locations, locale, device details, element names, headers), so the app keeps only what is needed to read a trace.
Means: tracing starts before the first render (the router must be wrapped once, before it renders, so `main.tsx` awaits the monitoring chunk); spans are streamed, so scrubbing is `beforeSendSpan` (`scrubSpan`), not `beforeSendTransaction`; INP/interaction and resource spans are off, no trace headers are sent, production sampling is `PRODUCTION_TRACE_RATE` (0.1). The Privacy Policy says traces are sampled and what they contain; change both together.

