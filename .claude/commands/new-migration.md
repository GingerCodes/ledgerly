---
description: Checklist for adding a Supabase migration safely (client version, deploy order, tests)
argument-hint: <short name of the change>
---

Adding a migration for: $ARGUMENTS

1. Create `supabase/migrations/<UTC timestamp>_<name>.sql`. If it adds a column, update `finance_apply_changes` as well: add the column to the recordset column list (a missing column is silently dropped) and raise the minimum `client_api_version` it accepts.
2. In the app, bump `CLIENT_API_VERSION` in `src/data/cloud-sync.ts` to match, and update `src/data/persistence.test.ts` (it asserts the version).
3. Update `schema.ts` (DDL and `upgradeLegacyBackup`), the hydrate column list in `cloud-sync.ts`, `rows.ts`, `queries.ts`, `commands.ts`, `validation.ts`, `models.ts`.
4. Add tests at each layer (see `docs/ARCHITECTURE.md`, "Add a field to a record").
5. In the pull request, state clearly: merging deploys immediately, and the user must run the migration in the Supabase SQL editor AFTER the app deploys. Never run SQL against the real project yourself.
6. Update `SESSION_CONTEXT.md` (migration list) and, if behaviour changed, `docs/`.
