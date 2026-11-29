/**
 * The Privacy, Terms and Support pages, written in plain English for a hobby project: no obligations beyond what is said here.
 * Keep this in step with what the app really does (see README: Google Analytics, account deletion, backups).
 * Inline links are written as [text](address); addresses starting with / stay inside the app.
 */
export const REPO_URL = 'https://github.com/GingerCodes/ledgerly'
export const ISSUES_URL = `${REPO_URL}/issues`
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
  title: 'Privacy',
  name: 'Privacy',
  dated: true,
  summary: 'Ledgerly is a hobby project run by one person. This page says, in plain words, what it stores about you, who else touches that data, and how to get rid of it.',
  blocks: [
    {
      heading: 'The short version',
      list: [
        'Ledgerly stores what you type into it so that it can show it back to you. That is the only reason it is stored.',
        'It does not show ads, and it does not sell your data.',
        'Usage analytics are off unless you click Allow, and they never include your name, email, amounts or descriptions.',
        'You can export your data, and you can delete your account and everything in it yourself, at any time.',
      ],
    },
    {
      heading: 'What is stored',
      paragraphs: ['Your account:'],
      list: [
        'your email address, and your name if you give it or sign in with Google;',
        'how you sign in (email and password, or Google). Passwords are handled by the sign-in service and are stored scrambled; I never see them;',
        'a few settings saved to your account, such as the year view (financial or calendar year).',
      ],
    },
    {
      heading: 'What you enter',
      paragraphs: ['Everything you put into Ledgerly is stored in your account so that it is there on all your devices:'],
      list: [
        'accounts and fixed deposits: the bank name, the account or reference number as you type it, opening balances and dates;',
        'transactions, categories, notes, reported balances and the history of edits to a transaction.',
      ],
    },
    {
      heading: 'What not to enter',
      paragraphs: ['Ledgerly records your finances; it does not need and should never be given passwords, PINs, card numbers or any bank login. Please do not put them in notes or descriptions. Account numbers are shown masked in the app, but they are stored as typed, so type only as much as you are comfortable with (the last few digits are enough).'],
    },
    {
      heading: 'Stored on your own device',
      paragraphs: ['Some things stay in your browser and are not sent to me: your colour theme and mode, how you last signed in, whether you dismissed the install banner, and your analytics choice.'],
    },
    {
      heading: 'Who else handles your data',
      paragraphs: ['Ledgerly runs on other companies\' services, which process data under their own policies:'],
      list: [
        '[Supabase](https://supabase.com/privacy) hosts the database and handles sign-in. This is where your account and finances are stored.',
        '[Vercel](https://vercel.com/legal/privacy-policy) serves the website and app files.',
        '[Google](https://policies.google.com/privacy) handles "Continue with Google" if you use it, and Google Analytics if you allow it (below).',
      ],
    },
    {
      heading: 'Analytics',
      paragraphs: [
        'Nothing is sent and no Google script is loaded until you click Allow on the "Help improve Ledgerly?" banner. If you allow it, Ledgerly tells Google Analytics which screen was opened (such as /overview) so I can see which parts get used. It never sends your name, email, user ID, amounts, descriptions or account details. Google still receives the usual details any website visit includes, such as your IP address, browser and device.',
        'You can change your mind in Settings → Account → Usage analytics.',
      ],
    },
    {
      heading: 'How it is protected, and the honest limits',
      list: [
        'Data travels over encrypted connections (HTTPS).',
        'The database has access rules so that one account cannot read another account\'s data.',
        'The backup file you can download is encrypted with a passphrase you choose; if you lose the passphrase, nobody can open it.',
        'As the person who runs Ledgerly, I can technically reach the database through the hosting dashboard. I do not go looking at anyone\'s finances, but no technical lock stops me, and nobody can promise perfect security, least of all a hobby project.',
      ],
    },
    {
      heading: 'Your choices',
      list: [
        'See and export it: Settings → Backup & import downloads your transactions as CSV files and a complete encrypted backup.',
        'Change your name: Settings → Account.',
        'Delete it: Settings → Account → Delete my account removes your account and all of your data for good. It cannot be undone. The hosting providers may keep their own short-lived backups for a limited time under their own policies.',
      ],
    },
    {
      heading: 'How long it is kept',
      paragraphs: ['Until you delete your account, or until Ledgerly is shut down (see the [terms](/terms) for what that means).'],
    },
    {
      heading: 'Children',
      paragraphs: ['Ledgerly is for adults managing their own money and is not meant for anyone under 18.'],
    },
    {
      heading: 'Changes and questions',
      paragraphs: [
        'If this page changes, the date above changes with it. Ledgerly is a hobby project: this page describes how it works today, in plain language, and is not a formal contract.',
        'For questions see [Support](/support). Support requests are public, so please never put personal or financial details in them.',
      ],
    },
  ],
}

export const TERMS: LegalDocument = {
  path: '/terms',
  title: 'Terms of use',
  name: 'Terms',
  dated: true,
  summary: 'Ledgerly is a free hobby project, offered as it is. These terms are short on purpose. The main point: use it if it is useful, but I do not owe you anything.',
  blocks: [
    {
      heading: 'The short version',
      list: [
        'It is free, personal and run in spare time, by one person.',
        'It comes with no promises: it may have bugs, go down, change or stop at any time.',
        'I am not responsible for what happens if you rely on it. Keep your own backups and check important numbers with your bank.',
      ],
    },
    {
      heading: 'What Ledgerly is',
      paragraphs: [
        'A tool for recording and looking at your own money in rupees: accounts, transactions, fixed deposits and reports. It is not a bank, it does not connect to your bank, and it never moves money.',
        'Numbers such as fixed deposit maturity values and month-end projections are estimates, not bank-confirmed figures. Nothing in Ledgerly is financial, tax, investment or legal advice.',
      ],
    },
    {
      heading: 'Your account',
      list: [
        'You must be 18 or over.',
        'Give accurate details, keep your sign-in private, and tell me through [Support](/support) if you think someone else has access (without posting your details).',
        'You are responsible for what you enter and for what you do with the results.',
      ],
    },
    {
      heading: 'Your data',
      paragraphs: [
        'Your data is yours. By using Ledgerly you let it store and process what you enter, only to run the app for you (see [Privacy](/privacy)).',
        'I do not promise your data will always be available or recoverable. Use Settings → Backup & import to export copies you keep yourself, and do it regularly.',
      ],
    },
    {
      heading: 'Using it fairly',
      paragraphs: ['Please do not use Ledgerly to break the law, to try to reach anyone else\'s data, to overload or attack the service, or to create accounts in bulk or by automated means.'],
    },
    {
      heading: 'No promises',
      paragraphs: [
        'Ledgerly is provided "as is" and "as available", with no warranty of any kind: not for accuracy, not for being free of bugs, not for being available when you need it, not for fitting your needs.',
        'Help through [Support](/support) is given when I can, with no promised response time, and there is no service level.',
        'I can add, change or remove features, pause the service, or shut Ledgerly down completely at any time, with or without notice. I will try to give notice and time to export your data where practical, but I am not obliged to.',
      ],
    },
    {
      heading: 'Limit of responsibility',
      paragraphs: ['To the fullest extent the law allows, I am not liable for any loss or damage from using, or not being able to use, Ledgerly: including wrong or lost data, downtime, or decisions you make using what it shows. Nothing here limits any responsibility that the law does not allow to be limited.'],
    },
    {
      heading: 'Ending things',
      paragraphs: ['You can stop using Ledgerly whenever you like and delete your account in Settings → Account. I can suspend or remove accounts that break these terms, and everything ends if Ledgerly is shut down.'],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: ['I may change these terms by updating this page and the date above. Using Ledgerly after a change means you accept it. If part of these terms cannot be enforced, the rest still applies.'],
    },
  ],
}

export const SUPPORT: LegalDocument = {
  path: '/support',
  title: 'Support',
  name: 'Support',
  dated: false,
  summary: 'Ledgerly is a hobby project, so help is best effort: I will look when I can, with no guaranteed reply time.',
  blocks: [
    {
      heading: 'Report a problem or ask something',
      paragraphs: [
        `Open an issue on [GitHub](${ISSUES_URL}). A free GitHub account is needed. Helpful details: what you did, what you expected, what happened, your device and browser, and the version shown at the bottom of the app.`,
        'Issues are public. Never post passwords, account numbers, balances, screenshots with your details, or anything else personal or financial.',
        'If you have found a security problem, open an issue that says so without any details, and I will work out how to talk to you privately.',
      ],
    },
    {
      heading: 'Common questions',
      qa: [
        { q: 'How do I get my data out?', a: 'Settings → Backup & import. Export transactions as CSV, or download a complete backup protected by your passphrase.' },
        { q: 'How do I delete my account?', a: 'Settings → Account → Delete my account. It removes everything and cannot be undone.' },
        { q: 'I forgot my password.', a: 'There is no password-reset screen yet. If you registered with Google, use "Continue with Google".' },
        { q: 'The app says it is out of date.', a: 'Reload the page (or reopen the installed app) to get the latest version.' },
        { q: 'My balance looks wrong.', a: 'Transfers between your accounts move money without counting as income or spending, and fixed deposits are shown separately from savings. Use Accounts → Balance snapshots to compare the app with your bank statement.' },
        { q: 'Can I install it on my phone?', a: 'Yes: open Ledgerly in your phone\'s browser and use Install, or Add to Home Screen.' },
      ],
    },
    {
      heading: 'The small print',
      paragraphs: ['This is a free project run in spare time, so see the [terms](/terms) and the [privacy page](/privacy) for what to expect.'],
    },
  ],
}

export const LEGAL_DOCUMENTS = [PRIVACY, TERMS, SUPPORT]
