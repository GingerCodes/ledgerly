# Design system

Status: living document. Last reviewed 29 November 2026. The code is the source of truth for exact values: colour tokens in `src/theme-tokens.css` (Classic) and `src/theme-aurora.css` (Aurora), semantic variables in `src/index.css`, motion in `src/motion.css`, layout in `src/styles/`.

## 1. Principles

1. **Calm and clear.** A few useful figures per screen, generous spacing, one primary action. The product is about confidence in your money, not gamified engagement.
2. **Fast first.** The most common action (adding a transaction) takes seconds: big amount, one-tap chips, sensible defaults.
3. **Phone first, desktop friendly.** Everything works one-handed on a phone; wider screens add a sidebar and side-by-side panels, not extra features.
4. **Honest.** Estimates look like estimates, empty states say what to do, errors say what happened and how to recover.
5. **Accessible by default.** Keyboard, screen reader, reduced motion and contrast are part of "done", not a later pass.

## 2. Brand

- **Name:** Ledgerly. **Mark:** a coin with an "L" on a rounded tile.
- **Logos:** Classic is the green coin; Aurora is the same design recoloured, with a brighter version for light mode and a deeper one for dark mode (`public/favicon*.svg`, PNG sizes, apple-touch icons). The in-app `Logo` follows palette and mode. The web-app manifest icons stay the green coin because a manifest cannot change per user.
- **Voice:** plain, friendly, specific. No jargon, no hype. The home page makes no claims it cannot back (no ratings, user counts, "bank-grade", "guaranteed"; a test enforces a banned list).

## 3. Palettes and modes

Two independent device-level choices: **palette** (Classic, Aurora) and **mode** (Light, Dark, Match device). The home page always uses Aurora. New accounts (created from 28 November 2026) default to Aurora; earlier accounts keep Classic until they choose. The theme is applied before first paint by `public/theme-init.js`.

| | Classic | Aurora |
|---|---|---|
| Feel | Calm, familiar, green | Modern, richer, aimed at younger users |
| Brand | Deep green `#245c48` | Indigo to violet gradient `#4f46e5 → #7a4be0`, with a soft glow |
| Accents | Coral, blue, purple, amber for categories | Indigo, violet, pink, mint, amber (`--chart-1…6`) |
| Positive / danger | Green / coral-red | Teal green `#08745a` / rose `#b3223f` |
| Page and cards (light) | `#f5f7f4` / white | `#f5f3ff` / white |
| Page and cards (dark) | deep green-black | `#0a0919` / `#14122b` |

Rules:
- Every palette defines **every** token for light and dark. A test fails if one is missing or unused.
- Aurora text must meet WCAG AA (4.5:1) on its backgrounds in both modes (tested for the main pairs).
- Dark values are derived from the light ones by role (lightness flipped); tune them in the token file, never in a component.

## 4. Colour tokens

Colours are CSS variables named by **role**, never by colour or hex.

- `--surface-*` backgrounds: `--surface` (cards), `--surface-subtle`, `--surface-brand-tint`, `--surface-danger-tint`, `--surface-info-tint`, `--surface-brand-solid`, `--surface-danger-solid`, then numbered shades.
- `--text-*` text and icons: `--text-heading`, `--text-body`, `--text-muted`, `--text-placeholder`, `--text-on-solid` (on filled brand/danger backgrounds), `--text-brand`, `--text-brand-strong`, `--text-danger`, `--text-info`, `--text-warning`, then numbered shades.
- `--border-*`: `--border`, `--border-subtle`, `--border-faint`, `--border-strong` (form controls), `--border-focus`, then numbered shades.
- Numbered shades are `<family>-<tone>-<n>` with tone neutral, brand (the palette's identity colour), danger, warning, info or accent; **1 is the strongest on a light background** (for surfaces, the lightest).
- Semantic variables in `index.css`: `--ink`, `--muted`, `--paper`, `--canvas`, `--gradient-primary`, `--glow`, `--card-accent`, `--positive`, `--shadow`, `--chart-1…6`, `--spark-*`, topbar and nav backgrounds.

Do: use a role token. Don't: write a hex or `rgb()` in component CSS, or add a token that is only used once without a reason (merge into an existing shade within a few percent).

## 5. Typography

- Figures and headings use a bold geometric face where available (`Manrope`), falling back to the system UI stack (`'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif`). Body text uses the system stack. No web fonts are downloaded.
- In-app text is 12px or larger; body 14–16px; form controls 16px on phones (avoids iOS zoom).
- Money is always shown with `formatRupees` (Indian grouping, ₹, two decimals), negative amounts with a minus sign, income in the positive colour and expenses in the danger colour in tables.
- Dates are shown in ISO form (`2026-11-20`) in tables and as "1 Apr 2026" in pickers.

## 6. Layout and responsiveness

- **Shell:** fixed sidebar (248px) on wide screens; on phones a bottom bar (Overview, Transactions, Reports) and a hamburger menu for Accounts and Settings. A sticky 68px top bar holds the page path and the split Add button.
- **Content:** max width 1120px, centred; 42px side padding on desktop, 12–17px on phones.
- **Breakpoints:** 420px (small phone), 760px (phone/tablet boundary: sidebar to bottom bar, tables to cards, dialog to bottom sheet), 1100px (tablet), 1500px (very wide).
- **Phones:** tables become cards; summary cards stay two across (net worth and "saved" span the row); amounts are large; touch targets are at least 44px.
- **Rule:** no screen may scroll sideways at any width. An end-to-end test checks every screen on desktop and phone.

## 7. Components

| Component | Notes |
|---|---|
| Buttons | Primary (gradient/solid + glow), secondary, quiet, danger, text button, icon button; 44px minimum on phones |
| `SegmentedControl` | Equal-width radios with a sliding highlight; used for type (expense/income/transfer, expense toned red), year view, theme mode, report type, transaction-list type |
| `ChoiceChips` | Single-choice rounded chips (radio semantics, roving tab stop, arrows move; optional "tap again to clear"); extra controls such as "More…" sit outside the radio group |
| `ComboBox` | Searchable list for categories; keyboard and screen-reader friendly |
| `DateRangePicker` | One field showing the range and the quick-range name; popover with chips (This week … Last year, Custom with two date inputs); focus moves in on open and back on close |
| `ModalDialog` | Centred on desktop, **bottom sheet on phones**; page behind is inert, scroll locked, focus trapped and restored, Escape and backdrop close |
| Add transaction form | Amount first (large, focused, decimal keypad), optional description, category chips, account chips (dropdown if more than four), date chips, note behind a link, sticky footer; Save & add another confirms inline |
| Cards and panels | Rounded 11px, 1px role border, soft shadow; Aurora adds the card accent gradient |
| Tables / cards | Data tables on wide screens; each row becomes a card on phones |
| Charts | Hand-built (no library): doughnut (conic gradient), bars, weekday columns, sparkline with area; colours from `--chart-1…6`; always paired with the numbers |
| Banners and toasts | Notice banner at the top of a screen (role `status`/`alert`); install, update and analytics banners bottom-right (above the bottom bar on phones) |
| Empty states | One line saying what is missing and what to do |
| Error screen | `ErrorBoundary`: what happened, Try again / Reload app |
| Footers | Home and legal pages: brand and tagline left, links and Log in right, stacked on narrow screens. App footer: version, Privacy / Terms / Support, privacy note |

Icons: `lucide-react`, 16–20px, decorative icons `aria-hidden`.

## 8. Motion

Tokens: `--ease-out`, `--ease-spring`, `--dur-fast` 140ms, `--dur` 240ms, `--dur-slow` 420ms. Motion explains change, it does not decorate: screens fade and rise in; cards and rows arrive in a short stagger; figures count up; charts draw in; dialogs and menus slide or spring; buttons respond to touch; the theme cross-fades.

**Everything is off when the user asks for reduced motion** (a CSS block and `prefersReducedMotion()`; also true in tests and e2e). Never rely on an animation to convey information.

## 9. Accessibility checklist

- Every control reachable and operable by keyboard; visible focus ring (`--border-focus`); logical tab order.
- Radio-style groups use `role="radiogroup"`/`radio`; dialogs use `role="dialog"` with `aria-modal` and a label; the page behind is `inert`.
- Colour is never the only signal (expense vs income also carry a sign and a label).
- Form controls have labels (visually hidden where the design omits them); errors use `role="alert"`; success messages `role="status"`.
- Touch targets 44px on phones. Text contrast at least 4.5:1 (tested for Aurora).
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- Page title follows the screen; skip link on public pages.

## 10. Content guidelines

- Say what happened and what to do next ("Your data was changed on another device. Ledgerly has loaded the latest version, so please make your change again.").
- Labels are short and concrete ("Paid from", "Received in", "Add a note"). Avoid internal terms: users never see "Supabase", "snapshot" (use "balance snapshot" only where reconciling), or "revision".
- Estimates say so ("Estimated maturity value, not bank-confirmed.").
- Legal and privacy copy lives in `src/features/legal/content.ts`, is written in a professional register as an open-source project, and must match the product's real behaviour.

## 11. When you change the design

1. Use the tokens and components above; add a new component to `src/components/` with a test.
2. For any CSS change, run `npm run e2e:visual:update` on `main` first and `npm run e2e:visual` on your branch, and look at every screen that changed, in both palettes, light and dark.
3. Check phone (390px), tablet (820px) and desktop (1280px), plus a 320px width.
4. Update this document if you add or change a pattern.
