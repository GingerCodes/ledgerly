---
description: Compare screenshots of every screen before and after a CSS or layout change
---

Use this for any change to `src/styles/`, `src/*.css`, tokens, or layout. The screenshots are local only and git-ignored.

1. Make sure the working tree changes are saved but the baseline comes from the main branch: `git stash` (or a second worktree on `main`), then `npm run e2e:visual:update` to take baseline pictures of every screen in both palettes, light and dark, on desktop and phone.
2. Restore your changes and run `npm run e2e:visual`. Playwright reports each screen that differs and writes a diff image under `test-results/`.
3. Look at every differing screen (open the diff images). Decide for each: intended, or a regression to fix.
4. Also check a 320px and a tablet width by hand if the change is responsive.
5. Summarise which screens changed and why in the pull request. Do not commit the pictures.
