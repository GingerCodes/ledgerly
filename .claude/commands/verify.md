---
description: Run every check a pull request needs (typecheck, lint, unit tests, end-to-end tests, build) and report
---

Run these in order from the repository root and stop at the first failure, fixing it before continuing:

1. `npm run typecheck`
2. `npm run lint`
3. `npm test`
4. `npm run e2e` (builds the app and runs Playwright on desktop and phone with a fake Supabase)
5. `npm run build`

Report each result with the counts (tests passed, e2e passed/skipped). Do not claim anything passed that you did not run. If the change touches CSS, also follow `/visual-check`.
