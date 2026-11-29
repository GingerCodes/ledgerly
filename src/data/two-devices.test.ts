import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import { SyncConflictError } from './cloud-sync'
import { fakeSupabase, testAccount, type FakeSupabaseOptions } from '../test-support/fake-supabase'
import { FinanceDatabase } from './finance-database'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

const base = { accounts: [testAccount('CASH', 'Cash', 0)], categories: [{ id: 'food', name: 'Food', parent_category_id: null, active: true }], transactions: [], fixed_deposits: [], balance_snapshots: [], transaction_changes: [] }
const snapshot = (revision: number, transactions: unknown[] = []) => ({ data: { revision, ...base, transactions }, error: null })
const fromOtherDevice = { id: 'other', date: '2026-11-02', type: 'expense', account_id: 'CASH', from_account_id: null, to_account_id: null, description: 'Saved on my phone', amount_paise: 5000, category_id: null, notes: '', created_at: '2026-11-02T00:00:00Z', updated_at: '2026-11-02T00:00:00Z' }
const mine = { date: '2026-11-03', type: 'expense' as const, accountId: 'CASH', fromAccountId: null, toAccountId: null, description: 'Saved on my laptop', amountPaise: 700, categoryId: null, notes: '' }
const conflict = { data: null, error: { message: 'FINANCE_CONFLICT: data changed in another session. Reload before saving.' } }

let counter = 0
async function open(queue: NonNullable<FakeSupabaseOptions['queue']>) {
  const applied: NonNullable<FakeSupabaseOptions['applied']> = []
  const database = await FinanceDatabase.open(fakeSupabase({}, { queue, applied }), `two-devices-${++counter}`)
  return { database, applied }
}

describe('two devices', () => {
  it('a save that loses to another device loads what that device saved, says so, and the next save goes through on the new revision', async () => {
    const { database, applied } = await open({ finance_load_snapshot: [snapshot(1), snapshot(5, [fromOtherDevice])], finance_apply_changes: [conflict] })
    await expect(database.saveTransaction(mine)).rejects.toBeInstanceOf(SyncConflictError)
    // the screen now shows the truth: the other device's entry, not the one that failed to save
    expect(database.getAllTransactions().map((item) => item.description)).toEqual(['Saved on my phone'])

    await database.saveTransaction(mine)
    expect(applied.at(-1)?.expected_revision).toBe(5)
    expect(database.getAllTransactions()).toHaveLength(2)
    await database.close()
  })

  it('still reports the conflict, keeping the local copy, if the reload itself fails (offline)', async () => {
    const { database } = await open({ finance_load_snapshot: [snapshot(1), { data: null, error: { message: 'network down' } }], finance_apply_changes: [conflict] })
    await expect(database.saveTransaction(mine)).rejects.toBeInstanceOf(SyncConflictError)
    expect(database.getAllTransactions()).toHaveLength(0) // the unsaved change was rolled back
    await database.close()
  })

  it('refreshFromServer loads newer data, and does nothing when nobody else has saved', async () => {
    const { database } = await open({ finance_load_snapshot: [snapshot(1), snapshot(1), snapshot(2, [fromOtherDevice])] })
    expect(await database.refreshFromServer()).toBe(false)
    expect(database.getAllTransactions()).toHaveLength(0)
    expect(await database.refreshFromServer()).toBe(true)
    expect(database.getAllTransactions().map((item) => item.id)).toEqual(['other'])
    await database.close()
  })

  it('a failed refresh leaves the data as it was, and later saves still work', async () => {
    const { database, applied } = await open({ finance_load_snapshot: [snapshot(1), { data: null, error: { message: 'network down' } }] })
    await expect(database.refreshFromServer()).rejects.toThrow('network down')
    await database.saveTransaction(mine)
    expect(applied.at(-1)?.expected_revision).toBe(1)
    await database.close()
  })

  it('a refresh waits for a save in progress instead of overlapping it', async () => {
    const { database } = await open({ finance_load_snapshot: [snapshot(1), snapshot(3, [fromOtherDevice])] })
    const saving = database.saveTransaction(mine)
    const refreshing = database.refreshFromServer()
    await Promise.all([saving, refreshing])
    // the server's copy (revision 3, newer than the save's revision 2) replaced ours after our save finished
    expect(database.getAllTransactions().map((item) => item.id)).toEqual(['other'])
    await database.close()
  })
})
