import type { Database } from 'sql.js'
import { currentTime, queryRows, readInteger } from './rows'

export const APPLICATION_ID = 1_347_866_450
export const CURRENT_SCHEMA_VERSION = 1

export const schema = `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('cash', 'savings')),
    institution TEXT NOT NULL DEFAULT '',
    account_number TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    opening_date TEXT NOT NULL,
    opening_balance_paise INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance_paise >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    UNIQUE (parent_category_id, name)
  );

  CREATE TABLE transactions (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
    account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
    from_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
    to_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
    description TEXT NOT NULL,
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK (
      (type = 'transfer'
        AND account_id IS NULL
        AND from_account_id IS NOT NULL
        AND to_account_id IS NOT NULL
        AND from_account_id <> to_account_id
        AND category_id IS NULL)
      OR
      (type IN ('expense', 'income')
        AND account_id IS NOT NULL
        AND from_account_id IS NULL
        AND to_account_id IS NULL)
    )
  );

  CREATE INDEX transactions_by_date ON transactions(date DESC);
  CREATE INDEX transactions_by_category_date ON transactions(category_id, date DESC);
  CREATE INDEX transactions_by_account_date ON transactions(account_id, date DESC);

  CREATE TABLE fixed_deposits (
    id TEXT PRIMARY KEY,
    name TEXT DEFAULT '', -- nullable on purpose: server rows have no name until the migration is run
    institution TEXT NOT NULL,
    account_number TEXT NOT NULL,
    principal_paise INTEGER NOT NULL CHECK (principal_paise > 0),
    start_date TEXT NOT NULL,
    maturity_date TEXT NOT NULL,
    annual_rate_basis_points INTEGER NOT NULL CHECK (annual_rate_basis_points >= 0),
    interest_type TEXT NOT NULL CHECK (interest_type IN ('simple', 'compound', 'payout')),
    compounds_per_year INTEGER NOT NULL CHECK (compounds_per_year BETWEEN 1 AND 365),
    linked_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    funding_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
    maturity_instruction TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'matured', 'closed')),
    closed_date TEXT,
    principal_returned INTEGER DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK (maturity_date >= start_date)
  );

  CREATE TABLE balance_snapshots (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    date TEXT NOT NULL,
    reported_balance_paise INTEGER NOT NULL CHECK (reported_balance_paise >= 0),
    source TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX snapshots_by_account_date ON balance_snapshots(account_id, date DESC);

  CREATE TABLE transaction_changes (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    changed_at TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    changed_fields_json TEXT NOT NULL
  );

  PRAGMA application_id = ${APPLICATION_ID};
  PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};
`

export const defaultCategories: Array<[string, string, string | null]> = [
  ['category-food', 'Food', null],
  ['category-groceries', 'Groceries', 'category-food'],
  ['category-dining', 'Dining', 'category-food'],
  ['category-housing', 'Housing', null],
  ['category-transport', 'Transport', null],
  ['category-utilities', 'Utilities', null],
  ['category-health', 'Health', null],
  ['category-personal', 'Personal', null],
  ['category-family', 'Family', null],
  ['category-education', 'Education', null],
  ['category-entertainment', 'Entertainment', null],
  ['category-fees', 'Fees and charges', null],
  ['category-other', 'Other', null],
]

export function getPragmaNumber(database: Database, pragma: string): number {
  const result = database.exec(`PRAGMA ${pragma}`)
  const value = result[0]?.values[0]?.[0]
  if (typeof value !== 'number') throw new Error(`Could not read SQLite ${pragma}.`)
  return value
}

export function verifyDatabase(database: Database): void {
  const result = database.exec('PRAGMA integrity_check')
  const integrity = result[0]?.values[0]?.[0]
  if (integrity !== 'ok') throw new Error('The finance database failed its SQLite integrity check.')
  if (database.exec('PRAGMA foreign_key_check').length > 0) {
    throw new Error('The finance database contains invalid record references.')
  }
  if (getPragmaNumber(database, 'application_id') !== APPLICATION_ID) {
    throw new Error('This file is not a Personal Finance Tracker database.')
  }
  if (getPragmaNumber(database, 'user_version') !== CURRENT_SCHEMA_VERSION) {
    throw new Error('This backup uses an unsupported finance database schema version.')
  }
  const tables = new Set(
    database
      .exec("SELECT name FROM sqlite_master WHERE type = 'table'")
      .flatMap((table) => table.values.map((row) => row[0]))
      .filter((name): name is string => typeof name === 'string'),
  )
  for (const table of [
    'accounts',
    'categories',
    'transactions',
    'fixed_deposits',
    'balance_snapshots',
    'transaction_changes',
  ]) {
    if (!tables.has(table)) throw new Error(`The database is missing the required "${table}" table.`)
  }
}

/** Adds the Cash account and the starting categories to a brand-new account. Returns whether anything was added. */
export function seedDefaults(database: Database): boolean {
  const now = currentTime()
  let changed = false
  const cashAccount = queryRows(database, 'SELECT id FROM accounts WHERE id = ?', ['CASH'])[0]
  if (!cashAccount) {
    database.run(
      `INSERT INTO accounts
        (id, name, type, institution, account_number, status, opening_date,
         opening_balance_paise, created_at, updated_at)
       VALUES (?, ?, 'cash', '', '', 'active', ?, 0, ?, ?)`,
      ['CASH', 'Cash on hand', now.slice(0, 10), now, now],
    )
    changed = true
  }

  const categoryCount = queryRows(database, 'SELECT COUNT(*) AS count FROM categories')[0]
  if (categoryCount && readInteger(categoryCount, 'count') === 0) {
    const statement = database.prepare(
      'INSERT INTO categories (id, name, parent_category_id, active) VALUES (?, ?, ?, 1)',
    )
    try {
      for (const [id, name, parentId] of defaultCategories) {
        statement.run([id, name, parentId])
      }
    } finally {
      statement.free()
    }
    changed = true
  }
  return changed
}

/** Backups made before some columns existed lack them; adds the missing ones so an old file can be restored. */
export function upgradeLegacyBackup(restored: Database): void {
  const depositColumns = restored.exec('PRAGMA table_info(fixed_deposits)')[0]?.values.map((column) => column[1]) ?? []
  if (!depositColumns.includes('funding_account_id')) {
    restored.run('ALTER TABLE fixed_deposits ADD COLUMN funding_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT')
  }
  if (!depositColumns.includes('closed_date')) restored.run('ALTER TABLE fixed_deposits ADD COLUMN closed_date TEXT')
  if (!depositColumns.includes('name')) restored.run("ALTER TABLE fixed_deposits ADD COLUMN name TEXT DEFAULT ''")
  if (!depositColumns.includes('principal_returned')) restored.run('ALTER TABLE fixed_deposits ADD COLUMN principal_returned INTEGER DEFAULT 0')
}
