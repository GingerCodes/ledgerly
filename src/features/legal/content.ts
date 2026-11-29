/**
 * The Privacy, Terms and Support pages. Ledgerly is an open-source project (MIT licence) maintained on a best-effort basis,
 * and the pages say so plainly. Keep them in step with what the app really does (see README: Google Analytics,
 * account deletion, backups). Inline links are written as [text](address); addresses starting with / stay inside the app.
 */
export const REPO_URL = 'https://github.com/GingerCodes/ledgerly'
export const ISSUES_URL = `${REPO_URL}/issues`
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`
export const UPDATED = '29 November 2026'

export type Block = { heading: string; paragraphs?: string[]; list?: string[]; /** Questions and answers, shown as expandable items. */ qa?: Array<{ q: string; a: string }> }
export interface LegalDocument {
  path: '/privacy' | '/terms' | '/support'
  title: string
  /** The browser tab title and the name used in analytics. */
  name: string
  summary: string
  blocks: Block[]
  /** Pages that show when they were last changed. */
  dated: boolean
}

export const PRIVACY: LegalDocument = {
  path: '/privacy',
  title: 'Privacy Policy',
  name: 'Privacy',
  dated: true,
  summary: 'Ledgerly is an open-source personal finance tracker. This policy explains what information the hosted service stores, how it is used, who else processes it, and how you can export or delete it.',
  blocks: [
    {
      heading: 'Summary',
      list: [
        'Ledgerly stores the information you enter so that it can display it back to you across your devices. It is not used for any other purpose.',
        'Ledgerly does not display advertising and does not sell personal information.',
        'Usage analytics are disabled unless you opt in. Error and performance reports, which help us fix and speed up the app, are anonymous. None of them ever includes your name, email address, amounts or descriptions.',
        'You can export your data and permanently delete your account and all associated data yourself at any time.',
      ],
    },
    {
      heading: 'Information we store',
      paragraphs: ['Account information:'],
      list: [
        'your email address and, if you provide it or sign in with Google, your name;',
        'the method you use to sign in (email and password, or Google). Passwords are handled by the authentication provider and are stored in hashed form; the maintainers never see them;',
        'preferences saved to your account, such as the year view (financial or calendar year).',
      ],
    },
    {
      heading: 'Information you enter',
      paragraphs: ['Everything you add to Ledgerly is stored in your account so that it is available on all of your devices:'],
      list: [
        'accounts and fixed deposits, including the institution name, the account or reference number as you enter it, opening balances and dates;',
        'transactions, categories, notes, reported balances and the edit history of a transaction.',
      ],
    },
    {
      heading: 'Information you should not enter',
      paragraphs: ['Ledgerly records your finances. It does not need, and you should never enter, passwords, PINs, card numbers or online-banking credentials, including in notes and descriptions. Account numbers are masked on screen but are stored exactly as entered, so we recommend entering only as much as you are comfortable with, for example the last four digits.'],
    },
    {
      heading: 'Information stored on your device',
      paragraphs: ['Some preferences are kept in your browser and are not sent to Ledgerly\'s servers: your colour theme and mode, the way you last signed in, whether you dismissed the install prompt, and your analytics choice.'],
    },
    {
      heading: 'How information is used',
      paragraphs: ['Your information is used to authenticate you, to store and display your records, and to keep the service secure and working. It is not used for profiling or advertising.'],
    },
    {
      heading: 'Service providers',
      paragraphs: ['Ledgerly relies on third-party services, each of which processes data under its own privacy policy:'],
      list: [
        '[Supabase](https://supabase.com/privacy) hosts the database and provides authentication. Your account and finances are stored here.',
        '[Vercel](https://vercel.com/legal/privacy-policy) hosts the website and application files.',
        '[Google](https://policies.google.com/privacy) provides "Continue with Google" if you choose to use it, and Google Analytics if you opt in (see below).',
        '[Sentry](https://sentry.io/privacy/) receives anonymous error and performance reports (see below).',
      ],
    },
    {
      heading: 'Analytics',
      paragraphs: [
        'Analytics are off by default. No analytics script is loaded and nothing is sent until you select Allow on the "Help improve Ledgerly?" banner. If you opt in, Ledgerly reports which screen was opened (for example /overview) to Google Analytics so that the maintainers can understand which features are used. It never sends your name, email address, user identifier, amounts, descriptions or account details. As with any website visit, Google also receives technical information such as your IP address, browser and device.',
        'You can withdraw consent at any time under Settings → Account → Usage analytics.',
      ],
    },
    {
      heading: 'Error and performance reporting',
      paragraphs: [
        'When something breaks in the app, Ledgerly sends an anonymous error report to Sentry so that the problem can be found and fixed. This is on for everyone and is not tied to the analytics choice.',
        'A report contains the type of error and its message, the technical stack trace, the screen where it happened (for example /reports, never the part of an address after the question mark), the app version, and your browser, operating system and device type. Before a report leaves your browser, amounts, account numbers, email addresses and long numbers are removed from the message. A report never contains your name, email address, user identifier, amounts, descriptions or notes, and the app sends no session recordings and no record of what you tap or type.',
        'A small sample (about one in ten) of page loads and screen changes is also timed so that slow screens can be found. A timing report contains only the name of the screen (for example /reports), the requests the app made to its own services (without any query or content), how long each step took and whether it succeeded, plus the app version and your browser and device type. Before it leaves your browser, everything else is removed.',
        'As with any online service, Sentry receives technical details such as an IP address when a report arrives. We configure our Sentry project not to store IP addresses and to keep reports only for a limited period.',
      ],
    },
    {
      heading: 'Security',
      list: [
        'Information is transmitted over encrypted connections (HTTPS).',
        'The database enforces access rules so that an account can only read its own records.',
        'The backup file you can download is encrypted with a passphrase of your choice. If you lose the passphrase, the backup cannot be recovered.',
        'The maintainers can technically access the hosted database through the infrastructure dashboard. They do not access user data except where necessary to operate, secure or repair the service. No online service can guarantee absolute security, and this is a community-maintained project provided without warranty.',
      ],
    },
    {
      heading: 'Your choices and rights',
      list: [
        'Access and export: Settings → Backup & import lets you download your transactions as CSV files and a complete encrypted backup.',
        'Correction: you can edit your records at any time, and your name under Settings → Account.',
        'Deletion: Settings → Account → Delete my account permanently removes your account and all of your data. This cannot be undone. Our hosting providers may retain short-lived backups for a limited period under their own policies.',
      ],
    },
    {
      heading: 'Retention',
      paragraphs: ['Your information is kept until you delete your account or the service is discontinued (see the [Terms of Use](/terms)).'],
    },
    {
      heading: 'Children',
      paragraphs: ['Ledgerly is intended for adults managing their own finances and is not directed at anyone under the age of 18.'],
    },
    {
      heading: 'Changes to this policy',
      paragraphs: ['We may update this policy from time to time. The date at the top of the page shows when it last changed. This page describes how the service works today in plain language and is not a formal contract.'],
    },
    {
      heading: 'Contact',
      paragraphs: ['Questions about privacy can be raised through [Support](/support). Support requests are public, so please do not include personal or financial information in them.'],
    },
  ],
}

export const TERMS: LegalDocument = {
  path: '/terms',
  title: 'Terms of Use',
  name: 'Terms',
  dated: true,
  summary: 'These terms apply to your use of the free hosted version of Ledgerly, an open-source personal finance tracker. By creating an account or using the service you agree to them.',
  blocks: [
    {
      heading: 'Summary',
      list: [
        'Ledgerly is free, open-source software and a hosted service maintained on a best-effort basis.',
        'The service is provided "as is", without warranties or guaranteed availability, and may change or be discontinued.',
        'It is a record-keeping tool and not financial advice. Keep your own backups and verify important figures with your bank.',
      ],
    },
    {
      heading: 'About the service',
      paragraphs: [
        'Ledgerly is a tool for recording and reviewing your own finances in Indian rupees, including accounts, transactions, fixed deposits and reports. It is not a bank or financial institution, it does not connect to your bank, and it never moves money.',
        'Figures such as fixed deposit maturity values and month-end projections are estimates and are not confirmed by any bank. Nothing in Ledgerly is financial, tax, investment or legal advice.',
      ],
    },
    {
      heading: 'Open-source software',
      paragraphs: [`The Ledgerly source code is published at [github.com/GingerCodes/ledgerly](${REPO_URL}) under the [MIT License](${LICENSE_URL}). That licence governs the code. These terms govern your use of the hosted service.`],
    },
    {
      heading: 'Your account',
      list: [
        'You must be at least 18 years old.',
        'You agree to provide accurate information and to keep your sign-in credentials confidential.',
        'If you believe your account has been accessed without your permission, let us know through [Support](/support) without posting personal details.',
        'You are responsible for the information you enter and for how you use the results.',
      ],
    },
    {
      heading: 'Your data',
      paragraphs: [
        'You retain ownership of your data. By using the service you authorise Ledgerly to store and process it solely to provide the service to you, as described in the [Privacy Policy](/privacy).',
        'Availability and recovery of your data are not guaranteed. Please use Settings → Backup & import to keep your own copies, and do so regularly.',
      ],
    },
    {
      heading: 'Acceptable use',
      paragraphs: ['You agree not to use the service unlawfully, to attempt to access another person\'s data, to disrupt or overload the service, or to create accounts in bulk or by automated means.'],
    },
    {
      heading: 'No warranty',
      paragraphs: [
        'The service is provided "as is" and "as available", without warranties of any kind, express or implied, including accuracy, reliability, availability, merchantability or fitness for a particular purpose.',
        'Support is provided on a best-effort basis through [Support](/support), with no guaranteed response time and no service-level commitment.',
      ],
    },
    {
      heading: 'Changes and discontinuation',
      paragraphs: ['We may add, change or remove features, suspend the service or discontinue it entirely at any time, with or without notice. Where practical we will give advance notice and a reasonable opportunity to export your data, but we are not obliged to.'],
    },
    {
      heading: 'Limitation of liability',
      paragraphs: ['To the fullest extent permitted by law, the maintainers and contributors are not liable for any loss or damage arising from your use of, or inability to use, the service, including inaccurate or lost data, downtime, or decisions made on the basis of information it displays. Nothing in these terms limits liability that cannot be limited by law.'],
    },
    {
      heading: 'Termination',
      paragraphs: ['You may stop using Ledgerly and delete your account at any time under Settings → Account. We may suspend or remove accounts that breach these terms, and all accounts end if the service is discontinued.'],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: ['We may update these terms by publishing a revised version on this page and updating the date above. Continuing to use the service after a change means you accept the revised terms. If any provision is found to be unenforceable, the remaining provisions continue to apply.'],
    },
  ],
}

export const SUPPORT: LegalDocument = {
  path: '/support',
  title: 'Support',
  name: 'Support',
  dated: false,
  summary: 'Ledgerly is an open-source project maintained on a best-effort basis. Help is provided when the maintainers are able, with no guaranteed response time.',
  blocks: [
    {
      heading: 'Report a problem or ask a question',
      paragraphs: [
        `Open an issue on [GitHub](${ISSUES_URL}) (a free GitHub account is required). Helpful details include what you did, what you expected, what happened, your device and browser, and the version shown at the bottom of the app.`,
        'Issues are public. Never post passwords, account numbers, balances, screenshots that show your details, or any other personal or financial information.',
        'If you believe you have found a security problem, open an issue that says so without including details, and the maintainers will arrange a private way to follow up.',
      ],
    },
    {
      heading: 'Common questions',
      qa: [
        { q: 'How do I export my data?', a: 'Go to Settings → Backup & import. You can export transactions as CSV files or download a complete backup protected by your passphrase.' },
        { q: 'How do I delete my account?', a: 'Go to Settings → Account → Delete my account. This permanently removes your account and all of your data and cannot be undone.' },
        { q: 'I forgot my password.', a: 'There is no password-reset screen yet. If you registered with Google, use "Continue with Google".' },
        { q: 'The app says it is out of date.', a: 'Reload the page, or reopen the installed app, to get the latest version.' },
        { q: 'A balance looks wrong.', a: 'Transfers between your accounts move money without counting as income or spending, and fixed deposits are shown separately from savings. Use Accounts → Balance snapshots to compare the app with your bank statement.' },
        { q: 'Can I install Ledgerly on my phone?', a: 'Yes. Open Ledgerly in your phone\'s browser and choose Install, or Add to Home Screen.' },
      ],
    },
    {
      heading: 'Source code and contributions',
      paragraphs: [`Ledgerly is open source under the [MIT License](${LICENSE_URL}). The code, the issue tracker and contribution discussions are on [GitHub](${REPO_URL}).`],
    },
    {
      heading: 'Related pages',
      paragraphs: ['See the [Terms of Use](/terms) and the [Privacy Policy](/privacy) for what to expect from the service.'],
    },
  ],
}

export const LEGAL_DOCUMENTS = [PRIVACY, TERMS, SUPPORT]
