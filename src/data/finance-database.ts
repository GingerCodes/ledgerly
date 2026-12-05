import initSqlJs, { type Database } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  Account,
  BalanceSnapshot,
  BalanceSnapshotInput,
  Category,
  FixedDeposit,
  FixedDepositInput,
  ImportedTransaction,
  Transaction,
  TransactionInput,
  TransactionType,
  YearSummary,
} from '../domain/models'
import {
  normalizeBalanceSnapshotInput,
  normalizeCategoryName,
  normalizeFixedDepositInput,
  normalizeSavingsAccountInput,
  validateFixedDepositClose,
  validateTransactionInput,
  type SavingsAccountInput,
} from '../domain/validation'
import {
  writeBalanceSnapshot,
  writeCategory,
  writeCategoryActive,
  writeFixedDeposit,
  writeFixedDepositClose,
  writeImportedTransactions,
  writeSavingsAccount,
  writeTransaction,
} from './commands'
import { hydrateDatabase, loadCloudSnapshot, saveCloudChanges, SyncConflictError, type CloudSnapshot } from './cloud-sync'
import * as queries from './queries'
import { queryRows } from './rows'
import { CURRENT_SCHEMA_VERSION, getPragmaNumber, schema, seedDefaults, upgradeLegacyBackup, verifyDatabase } from './schema'

type SqlJs = Awaited<ReturnType<typeof initSqlJs>>

/**
 * The signed-in user's finances: an in-memory SQLite copy of their server data. This class owns the connection, the
 * write queue (every change runs in a transaction, is saved to the server, and is undone if either step fails) and
 * backup, restore and account deletion. What it reads lives in ./queries, what it writes in ./commands, the input
 * rules in ../domain/validation, the table definitions in ./schema and the server exchange in ./cloud-sync.
 */
export class FinanceDatabase {
  private static readonly openings = new Map<string, Promise<FinanceDatabase>>()
  private readonly sql: SqlJs
  private readonly client: SupabaseClient
  private readonly userId: string
  private database: Database
  private cloudRevision: number
  private writeQueue: Promise<void> = Promise.resolve()
  private closed = false

  private constructor(sql: SqlJs, database: Database, client: SupabaseClient, userId: string, cloudRevision: number) {
    this.sql = sql
    this.database = database
    this.client = client
    this.userId = userId
    this.cloudRevision = cloudRevision
  }

  static open(client: SupabaseClient, userId: string): Promise<FinanceDatabase> {
    const opening = this.openings.get(userId)
    if (opening) return opening

    const nextOpening = this.openFresh(client, userId).catch((error: unknown) => {
      if (this.openings.get(userId) === nextOpening) this.openings.delete(userId)
      throw error
    })
    this.openings.set(userId, nextOpening)
    return nextOpening
  }

  private static async openFresh(client: SupabaseClient, userId: string, retried = false): Promise<FinanceDatabase> {
    const snapshot = await loadCloudSnapshot(client)

    const sql = await initSqlJs({ locateFile: () => wasmUrl })
    const database = FinanceDatabase.build(sql, snapshot)
    try {
      const financeDatabase = new FinanceDatabase(sql, database, client, userId, snapshot.revision)
      if (seedDefaults(database)) {
        const emptyDatabase = new sql.Database()
        emptyDatabase.run('PRAGMA foreign_keys = ON')
        emptyDatabase.run(schema)
        try {
          await financeDatabase.saveToServer(emptyDatabase)
        } catch (error) {
          // Another tab set up this brand-new account first (for example the email-confirmation tab): use its data.
          if (!retried && error instanceof SyncConflictError) {
            database.close()
            return FinanceDatabase.openFresh(client, userId, true)
          }
          throw error
        } finally {
          emptyDatabase.close()
        }
      }
      return financeDatabase
    } catch (error) {
      database.close()
      throw error
    }
  }

  /** A fresh in-memory database holding the server's data, checked for integrity. */
  private static build(sql: SqlJs, snapshot: CloudSnapshot): Database {
    const database = new sql.Database()
    try {
      database.run('PRAGMA foreign_keys = ON')
      database.run(schema)
      hydrateDatabase(database, snapshot)
      verifyDatabase(database)
      if (getPragmaNumber(database, 'user_version') !== CURRENT_SCHEMA_VERSION) {
        throw new Error('The finance database schema is not supported by this app version.')
      }
      return database
    } catch (error) {
      database.close()
      throw error
    }
  }

  /**
   * Replaces the in-memory copy with the latest data from the server (or, with `onlyIfNewer`, only if someone saved
   * since). Returns whether it was replaced. Only call it from inside the write queue.
   */
  private async loadLatest(onlyIfNewer = false): Promise<boolean> {
    const snapshot = await loadCloudSnapshot(this.client)
    if (onlyIfNewer && snapshot.revision === this.cloudRevision) return false
    const latest = FinanceDatabase.build(this.sql, snapshot)
    this.database.close()
    this.database = latest
    this.cloudRevision = snapshot.revision
    return true
  }

  /**
   * Picks up changes another device or tab has saved. Returns whether anything new was loaded. It waits for any save in
   * progress, and saves wait for it, so the two never overlap.
   */
  refreshFromServer(): Promise<boolean> {
    const task = this.writeQueue.then(() => this.loadLatest(true))
    this.writeQueue = task.then(() => undefined, () => undefined)
    return task
  }

  /** Sends what differs between `previous` and the current database to the server. */
  private async saveToServer(previous: Database): Promise<void> {
    this.cloudRevision = await saveCloudChanges(this.client, this.cloudRevision, previous, this.database)
  }

  private enqueueWrite<T>(operation: (database: Database) => T): Promise<T> {
    const task = this.writeQueue.then(async () => {
      const previousBytes = this.database.export()
      const previousDatabase = new this.sql.Database(previousBytes)
      this.database.run('BEGIN IMMEDIATE')
      let committed = false
      try {
        const result = operation(this.database)
        this.database.run('COMMIT')
        committed = true
        await this.saveToServer(previousDatabase)
        return result
      } catch (error) {
        if (!committed) {
          try {
            this.database.run('ROLLBACK')
          } catch (rollbackError) {
            throw new AggregateError(
              [error, rollbackError],
              'The finance update failed and SQLite could not roll back the transaction.',
            )
          }
        } else {
          this.database.close()
          this.database = new this.sql.Database(previousBytes)
          this.database.run('PRAGMA foreign_keys = ON')
        }
        // Another device saved first: load what it saved, so the screen shows the truth and the next save can go through.
        if (error instanceof SyncConflictError) {
          try { await this.loadLatest() } catch { /* offline right now: keep the local copy; a reload will fix it */ }
        }
        throw error
      } finally {
        previousDatabase.close()
      }
    })
    this.writeQueue = task.then(() => undefined, () => undefined)
    return task
  }

  // ---- reads (see ./queries)

  getAccounts(): Account[] { return queries.getAccounts(this.database) }
  getCategories(): Category[] { return queries.getCategories(this.database) }
  /** Transactions dated from `startDate` to `endDate` inclusive (ISO dates), newest first, optionally of one `type` and matching a text search. */
  getTransactions(startDate: string, endDate: string, search = '', type: TransactionType | null = null, accountId: string | null = null): Transaction[] {
    return queries.getTransactions(this.database, startDate, endDate, search, type, accountId)
  }
  getAllTransactions(): Transaction[] { return queries.getAllTransactions(this.database) }
  getSuggestionTransactions(): Transaction[] { return queries.getSuggestionTransactions(this.database) }
  getRecentTransactions(limit: number): Transaction[] { return queries.getRecentTransactions(this.database, limit) }
  getExpenseReportTransactions(
    startDate: string,
    endDate: string,
    categoryIds: string[] | null,
    accountId: string | null = null,
    /** Reports cover spending or earnings, one at a time; transfers are never part of a report. */
    type: 'expense' | 'income' = 'expense',
  ): Transaction[] {
    return queries.getExpenseReportTransactions(this.database, startDate, endDate, categoryIds, accountId, type)
  }
  getFixedDeposits(): FixedDeposit[] { return queries.getFixedDeposits(this.database) }
  getBalanceSnapshots(): BalanceSnapshot[] { return queries.getBalanceSnapshots(this.database) }
  /** Totals for transactions dated from `startDate` to `endDate` inclusive (ISO dates). */
  getPeriodSummary(startDate: string, endDate: string): YearSummary { return queries.getPeriodSummary(this.database, startDate, endDate) }

  // ---- changes: validate (../domain/validation), then run the SQL in the write queue (see ./commands)

  async saveAccount(input: SavingsAccountInput): Promise<string> {
    const fields = normalizeSavingsAccountInput(input)
    return this.enqueueWrite((database) => writeSavingsAccount(database, input, fields))
  }

  async saveCategory(input: { id?: string; name: string; parentCategoryId: string | null }): Promise<string> {
    const name = normalizeCategoryName(input.name)
    return this.enqueueWrite((database) => writeCategory(database, input, name))
  }

  async setCategoryActive(id: string, active: boolean): Promise<void> {
    await this.enqueueWrite((database) => writeCategoryActive(database, id, active))
  }

  async saveTransaction(input: TransactionInput, reason = ''): Promise<string> {
    validateTransactionInput(input)
    return this.enqueueWrite((database) => writeTransaction(database, input, reason))
  }

  async saveFixedDeposit(input: FixedDepositInput): Promise<string> {
    const fields = normalizeFixedDepositInput(input)
    return this.enqueueWrite((database) => writeFixedDeposit(database, input, fields))
  }

  /**
   * Closes a deposit. Its principal goes back to `accountId` (the balance rule counts it once the deposit is
   * closed) and any interest is recorded as income in that account on the closing date.
   */
  async closeFixedDeposit(id: string, input: { date: string; accountId: string; interestPaise: number; returnPrincipal?: boolean }): Promise<void> {
    validateFixedDepositClose(input)
    await this.enqueueWrite((database) => writeFixedDepositClose(database, id, input))
  }

  async saveBalanceSnapshot(input: BalanceSnapshotInput): Promise<string> {
    const fields = normalizeBalanceSnapshotInput(input)
    return this.enqueueWrite((database) => writeBalanceSnapshot(database, input, fields))
  }

  async importTransactions(rows: ImportedTransaction[]): Promise<{ imported: number; duplicates: number }> {
    const accounts = new Set(this.getAccounts().map((account) => account.id))
    const categories = new Set(this.getCategories().map((category) => category.id))
    const seen = new Set<string>()
    const newRows: ImportedTransaction[] = []
    let duplicates = 0

    for (const row of rows) {
      if (seen.has(row.transaction.id) || queryRows(this.database, 'SELECT id FROM transactions WHERE id = ?', [row.transaction.id]).length > 0) {
        duplicates += 1
        seen.add(row.transaction.id)
        continue
      }
      if (row.transaction.accountId && !accounts.has(row.transaction.accountId)) {
        throw new Error(`CSV row ${row.rowNumber}: account ${row.transaction.accountId} is missing.`)
      }
      if (row.transaction.fromAccountId && !accounts.has(row.transaction.fromAccountId)) {
        throw new Error(`CSV row ${row.rowNumber}: source account is missing.`)
      }
      if (row.transaction.toAccountId && !accounts.has(row.transaction.toAccountId)) {
        throw new Error(`CSV row ${row.rowNumber}: destination account is missing.`)
      }
      if (row.transaction.categoryId && !categories.has(row.transaction.categoryId)) {
        throw new Error(`CSV row ${row.rowNumber}: category is missing.`)
      }
      validateTransactionInput(row.transaction)
      newRows.push(row)
      seen.add(row.transaction.id)
    }

    await this.enqueueWrite((database) => writeImportedTransactions(database, newRows))
    return { imported: newRows.length, duplicates }
  }

  // ---- backup, restore, delete

  async getBackupBytes(): Promise<Uint8Array> {
    await this.writeQueue
    return this.database.export()
  }

  async restoreBackupBytes(bytes: Uint8Array): Promise<void> {
    await this.writeQueue
    let restored: Database | undefined
    try {
      restored = new this.sql.Database(bytes)
      restored.run('PRAGMA foreign_keys = ON')
      upgradeLegacyBackup(restored)
      verifyDatabase(restored)
    } catch (error) {
      restored?.close()
      throw new Error(
        error instanceof Error ? `Backup validation failed: ${error.message}` : 'Backup validation failed.',
      )
    }

    const previous = this.database
    this.database = restored
    try {
      const previousDatabase = new this.sql.Database(previous.export())
      try {
        await this.saveToServer(previousDatabase)
      } finally {
        previousDatabase.close()
      }
      previous.close()
    } catch (error) {
      this.database = previous
      restored.close()
      throw error
    }
  }

  /** Permanently deletes the signed-in user's account and all finance data, then closes this database. */
  async deleteAccount(): Promise<void> {
    await this.writeQueue
    const { error } = await this.client.rpc('finance_delete_account')
    if (error) throw new Error(`Could not delete your account: ${error.message}`)
    await this.close()
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    FinanceDatabase.openings.delete(this.userId)
    await this.writeQueue
    this.database.close()
  }
}
