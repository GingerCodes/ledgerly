# Product requirements

Status: living document. Last reviewed 29 November 2026.

## 1. Vision

A calm, private place for an individual in India to see where their money is and where it went: spending, savings accounts and fixed deposits in one view, with honest numbers and no bank connections to set up.

Long term it is an open-source product that any person in India can sign up for and use for free. Better insight (what changed this month, what is coming up, how savings are doing) is what should set it apart from a spreadsheet.

## 2. Users

**Primary: an individual who manages their own money in rupees**, typically salaried or self-employed, with a few savings accounts, some fixed deposits and cash spending, who currently uses a spreadsheet, a notes app or nothing. Comfortable on a phone first, sometimes a laptop.

They want to:
- add a transaction in a few seconds, on the go;
- see this month's income, spending and savings, and how it compares with last month;
- keep track of fixed deposits (including ones that started before they began using the app) and when they mature or pay interest;
- check that the app agrees with their bank statement;
- keep their data private and be able to take it with them.

Not a target (yet): couples or families sharing one view, small businesses, people outside India, anyone who expects automatic bank syncing.

## 3. Principles

1. **Private by design.** Each account sees only its own data. Analytics are opt-in and never carry financial details. Data can be exported and deleted by the user.
2. **Honest numbers.** Estimates are labelled as estimates (FD maturity values, month-end projections). Nothing claims to be bank-confirmed. Anything the app calculates must be explainable from what the user entered.
3. **Fast to enter, calm to read.** Adding a transaction should feel like a quick note, not a form. Screens show a few useful things, not everything.
4. **India first.** Rupees with lakh/crore grouping, the April-to-March financial year as the default, fixed deposits with quarterly interest payout, cash as a first-class account.
5. **Records, not actions.** Ledgerly never moves money, never connects to a bank, and never gives financial advice.

## 4. Goals and non-goals

Goals
- Accurate record keeping and clear insight for one person's finances.
- Works as an installable app on phones and as a website on desktop.
- Free to use, open source (MIT), operated on a best-effort basis.

Non-goals (for now)
- Bank, UPI or credit-card integrations, payments, or any money movement.
- Currencies other than INR.
- Investment tracking beyond fixed deposits (mutual funds, stocks, gold, loans).
- Shared or family dashboards (explored and set aside, see `docs/DECISIONS.md`).
- Financial, tax or investment advice.
- Offline use: data needs the network (the app shell is cached, the data is not).

## 5. Functional requirements

Status: **Shipped**, **Planned**, **Idea**.

### 5.1 Accounts and sign-in
| Requirement | Status |
|---|---|
| Sign up and sign in with Google (primary) or email and password; full name collected at registration | Shipped |
| Password reset by email | Planned (not built; the Support page says so) |
| Cash account that always exists; any number of savings accounts shown as bank + last four digits | Shipped |
| Delete account and all data from Settings, with confirmation | Shipped |
| Installable PWA with an in-app install prompt and an "update available" prompt | Shipped |

### 5.2 Transactions
| Requirement | Status |
|---|---|
| Expense, income and transfer between accounts; transfers never count as income or spending | Shipped |
| Amount-first entry: amount, one-tap category, account and date chips; description optional; Save & add another | Shipped |
| Smart defaults: most-used categories for the type, account of the latest entry, category from a repeated description | Shipped |
| Edit a transaction with a recorded history of what changed and why | Shipped |
| Expenses can be paid from any account | Shipped |
| Filter the list by period, month and type; search descriptions; export to CSV; import validated CSV | Shipped |
| Nested categories with archive; default set provided | Shipped |
| Recurring and scheduled transactions (rent, salary, SIP-like) | Idea |

### 5.3 Savings accounts and fixed deposits
| Requirement | Status |
|---|---|
| Savings accounts with opening balance and date; balance computed from history | Shipped |
| Fixed deposits: simple, compound or interest-payout (monthly, quarterly, half-yearly, yearly); maturity estimate; "coming up" reminders | Shipped |
| Deposits with or without a funding account (backdated deposits); principal credit on closing is chosen by the user for unfunded deposits | Shipped |
| Close a deposit: principal returns to the chosen account, interest becomes income | Shipped |
| Record interest received for payout deposits | Shipped |
| Balance snapshots to compare the app against a bank statement | Shipped |

### 5.4 Overview and reports
| Requirement | Status |
|---|---|
| Monthly overview with a month picker: net worth with 12-month trend, income, expenses, saved, each vs last month | Shipped |
| Spending by category (doughnut) with change since last month, daily average, largest expense, month-end projection | Shipped |
| Coming up: deposits maturing soon, interest due, savings balances | Shipped |
| Reports for spending or income over any period (quick ranges or custom), filtered by account and category, with CSV export | Shipped |
| Financial-year (default) or calendar-year view, saved per account | Shipped |
| Monthly budgets with a progress nudge | Idea |
| Savings goals | Idea |
| An automatic "what changed this month" summary | Idea |

### 5.5 Data ownership
| Requirement | Status |
|---|---|
| CSV export (transactions) and encrypted full backup and restore (AES-256-GCM, user passphrase) | Shipped |
| Data identical on every device; a change made on another device is picked up and conflicts are handled | Shipped |

### 5.6 Public site and trust
| Requirement | Status |
|---|---|
| Home page explaining the product, with Log in / Get started | Shipped |
| Privacy Policy, Terms of Use and Support pages; support through GitHub Issues | Shipped |
| Open-source licence (MIT) | Shipped |
| Legal review of Privacy and Terms before a wide public launch | To do (owner) |

## 6. Business rules

- **Money:** stored as integer paise; shown with Indian grouping (₹1,23,456.00).
- **Balance of an account** = opening balance + income + incoming transfers − expenses − outgoing transfers − the principal of each deposit funded from it (from the deposit's start date) + the principal of each closed deposit paid into it (from its closing date; for a deposit with no funding account only if the user chose to add it). One implementation: `src/domain/balances.ts`.
- **Net worth** at a month end = cash + savings balances + principal of deposits not yet closed. Accounts count from their opening date or their first transaction if earlier. Interest not yet received is not included.
- **Reports** cover expenses or income, one at a time; transfers are excluded. Date boundaries are inclusive.
- **Fixed-deposit interest payouts** are received income, recorded by the user, matched to the payout schedule by a fixed description and date window.
- **Year view:** the financial year runs 1 April to 31 March; January to March belong to the year that started the previous April.
- **Estimates** (maturity value, projection) are labelled as estimates.
- **Weeks** run Monday to Sunday.

## 7. Non-functional requirements

- **Privacy and security:** per-account isolation enforced in the database; HTTPS; strict content-security policy; no financial data in analytics; CSV export neutralises spreadsheet formulas; users told not to enter credentials.
- **Performance:** first screen quick on a mid-range phone; heavy code (the database engine, Reports, Accounts, Settings) loads on demand. Designed comfortably for tens of thousands of transactions; beyond that see the scale notes in `docs/ARCHITECTURE.md`.
- **Accessibility:** keyboard operable, visible focus, 44px touch targets on phones, reduced-motion support, Aurora text contrast of at least 4.5:1.
- **Compatibility:** current Chrome, Edge, Safari and Firefox; installable on Android and iOS.
- **Reliability:** a failed save never leaves local and server data out of step; stale clients are refused rather than allowed to overwrite newer columns; crashes are reported anonymously (Sentry, scrubbed of anything the user entered) so they can be fixed.
- **Operations:** deploys only from `main` after lint, type check, unit tests and end-to-end tests pass; releases are tagged.

## 8. Backlog and open items

Ordered by what most improves the product for a public launch:
1. Password reset screen.
2. Branch protection requiring the Checks job on `main` (repository setting).
3. Real-device checks on iPhone (keyboard with the add sheet, installed app).
4. Legal review of Privacy and Terms.
5. Monthly budgets and recurring transactions (largest "better insight" wins).
6. Incremental saves and paged loading, and a cheap "has anything changed" call, once histories get large.
7. Cleanup: rename the "expense" report code now that it covers income; move report filter state out of the app shell.

Open questions
- Should the hosted service have a private support channel (an email address) in addition to public GitHub Issues?
- Which insight should come first: budgets, recurring transactions, goals, or a monthly summary?
