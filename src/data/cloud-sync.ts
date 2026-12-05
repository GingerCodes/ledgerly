import type { Database, SqlValue } from 'sql.js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { queryRows, readString, type SqlRow } from './rows'

/** Sent with every save. The database function refuses saves from older app versions (see 20261128100000_require_current_client.sql) so a stale cached copy cannot overwrite columns it does not know about. Raise it whenever a migration adds a column. */
export const CLIENT_API_VERSION = 6
export const snapshotTables = [
  'accounts',
  'categories',
  'transactions',
  'fixed_deposits',
  'balance_snapshots',
  'transaction_changes',
] as const

type SnapshotTable = typeof snapshotTables[number]
export type CloudSnapshot = Record<SnapshotTable, SqlRow[]> & { revision: number }
type TableChanges = { upsert: SqlRow[]; delete: string[] }
export type CloudChanges = Record<SnapshotTable, TableChanges>

export function parseCloudSnapshot(value: unknown): CloudSnapshot {
  if (typeof value !== 'object' || value === null || !('revision' in value)) {
    throw new Error('The server returned an invalid finance snapshot.')
  }
  const record = value as Record<string, unknown>
  if (typeof record.revision !== 'number' || !Number.isSafeInteger(record.revision) || record.revision < 0) {
    throw new Error('The server returned an invalid finance revision.')
  }

  const snapshot = { revision: record.revision } as CloudSnapshot
  for (const table of snapshotTables) {
    const rows = record[table]
    if (!Array.isArray(rows)) throw new Error(`The server returned invalid ${table} data.`)
    snapshot[table] = rows.map((row) => {
      if (typeof row !== 'object' || row === null || Array.isArray(row)) {
        throw new Error(`The server returned an invalid row in ${table}.`)
      }
      const values: SqlRow = {}
      for (const [column, item] of Object.entries(row)) {
        if (item === null || typeof item === 'string') {
          values[column] = item
        } else if (typeof item === 'number' && Number.isSafeInteger(item)) {
          values[column] = item
        } else if (typeof item === 'boolean') {
          values[column] = item ? 1 : 0
        } else {
          throw new Error(`The server returned an unsupported value in ${table}.${column}.`)
        }
      }
      return values
    })
  }
  return snapshot
}

function insertSnapshotRows(database: Database, table: string, rows: SqlRow[], columns: string[]): void {
  const placeholders = columns.map(() => '?').join(', ')
  const statement = database.prepare(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
  )
  try {
    for (const row of rows) {
      const values: SqlValue[] = columns.map((column) => {
        const value = row[column]
        if (typeof value === 'boolean') return Number(value)
        if (value === undefined) return null
        return value
      })
      statement.run(values)
    }
  } finally {
    statement.free()
  }
}

export function hydrateDatabase(database: Database, snapshot: CloudSnapshot): void {
  insertSnapshotRows(database, 'accounts', snapshot.accounts, [
    'id', 'name', 'type', 'institution', 'account_number', 'status', 'opening_date',
    'opening_balance_paise', 'created_at', 'updated_at',
  ])
  insertSnapshotRows(database, 'categories', snapshot.categories.map((row) => ({
    ...row,
    parent_category_id: null,
  })), ['id', 'name', 'parent_category_id', 'active'])
  for (const row of snapshot.categories) {
    const parentId = row.parent_category_id
    if (parentId !== null) {
      if (typeof parentId !== 'string') throw new Error('The server returned an invalid category parent.')
      database.run('UPDATE categories SET parent_category_id = ? WHERE id = ?', [
        parentId,
        readString(row, 'id'),
      ])
    }
  }
  insertSnapshotRows(database, 'transactions', snapshot.transactions, [
    'id', 'date', 'type', 'account_id', 'from_account_id', 'to_account_id', 'description',
    'amount_paise', 'category_id', 'notes', 'created_at', 'updated_at',
  ])
  insertSnapshotRows(database, 'fixed_deposits', snapshot.fixed_deposits, [
    'id', 'name', 'institution', 'account_number', 'principal_paise', 'start_date', 'maturity_date',
    'annual_rate_basis_points', 'interest_type', 'compounds_per_year', 'linked_account_id',
    'funding_account_id', 'maturity_instruction', 'status', 'closed_date', 'principal_returned', 'notes', 'created_at', 'updated_at',
  ])
  insertSnapshotRows(database, 'balance_snapshots', snapshot.balance_snapshots, [
    'id', 'account_id', 'date', 'reported_balance_paise', 'source', 'notes', 'created_at',
  ])
  insertSnapshotRows(database, 'transaction_changes', snapshot.transaction_changes, [
    'id', 'transaction_id', 'changed_at', 'reason', 'changed_fields_json',
  ])
  const violations = database.exec('PRAGMA foreign_key_check')
  if (violations.length > 0) throw new Error('Your finance data contains invalid references.')
}

export function getCloudChanges(previous: Database, current: Database): CloudChanges {
  return Object.fromEntries(snapshotTables.map((table) => {
    const before = queryRows(previous, `SELECT * FROM ${table}`)
    const after = queryRows(current, `SELECT * FROM ${table}`)
    const beforeById = new Map(before.map((row) => [readString(row, 'id'), row]))
    const afterById = new Map(after.map((row) => [readString(row, 'id'), row]))
    return [table, {
      upsert: after.filter((row) => {
        const oldRow = beforeById.get(readString(row, 'id'))
        return !oldRow || JSON.stringify(oldRow) !== JSON.stringify(row)
      }).map((row) => table === 'categories'
        ? { ...row, active: row.active === 1 }
        : row),
      delete: before
        .map((row) => readString(row, 'id'))
        .filter((id) => !afterById.has(id)),
    }]
  })) as CloudChanges
}

/** The server refused a save because the data was changed from another device or tab since this copy was loaded. */
export class SyncConflictError extends Error {
  constructor() {
    super('Your data was changed on another device. Ledgerly has loaded the latest version, so please make your change again.')
    this.name = 'SyncConflictError'
  }
}

/** Fetches the signed-in user's whole finance snapshot from the server. */
export async function loadCloudSnapshot(client: SupabaseClient): Promise<CloudSnapshot> {
  const { data, error } = await client.rpc('finance_load_snapshot')
  if (error) {
    const diagnostics = [error.code, error.details, error.hint].filter(Boolean).join(' ')
    const message = error.code === 'PGRST002'
      ? 'The data service cannot reach its database while loading. Check the project API and database status.'
      : error.message
    throw new Error(`Could not load your finance data: ${message}${diagnostics ? ` (${diagnostics})` : ''}`)
  }
  return parseCloudSnapshot(data)
}

/** Sends the rows that differ between `previous` and `current` to the server and returns the new revision. */
export async function saveCloudChanges(client: SupabaseClient, expectedRevision: number, previous: Database, current: Database): Promise<number> {
  const changes = getCloudChanges(previous, current)
  const { data, error } = await client.rpc('finance_apply_changes', {
    expected_revision: expectedRevision,
    changes: { ...changes, client_api_version: CLIENT_API_VERSION },
  })
  if (error?.message.includes('FINANCE_CONFLICT')) throw new SyncConflictError()
  if (error?.message.includes('FINANCE_OUTDATED')) throw new Error('This version of Ledgerly is out of date. Reload the page to update.')
  if (error) throw new Error(`Could not save your finance data: ${error.message}`)
  if (typeof data !== 'number' || !Number.isSafeInteger(data)) {
    throw new Error('The server returned an invalid finance revision after saving.')
  }
  return data
}
