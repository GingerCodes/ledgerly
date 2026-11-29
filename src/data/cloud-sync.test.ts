import { createRequire } from 'node:module'
import initSqlJs from 'sql.js'
import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CLIENT_API_VERSION, getCloudChanges, loadCloudSnapshot, parseCloudSnapshot, saveCloudChanges, SyncConflictError } from './cloud-sync'
import { schema, seedDefaults } from './schema'

const emptySnapshot = { revision: 3, accounts: [], categories: [], transactions: [], fixed_deposits: [], balance_snapshots: [], transaction_changes: [] }
const clientReturning = (result: { data?: unknown; error?: { message: string; code?: string } | null }) => ({ rpc: vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null })) }) as unknown as SupabaseClient & { rpc: ReturnType<typeof vi.fn> }

describe('parseCloudSnapshot', () => {
  it('accepts a well-formed snapshot and turns booleans into 0/1', () => {
    const parsed = parseCloudSnapshot({ ...emptySnapshot, categories: [{ id: 'c', name: 'Food', parent_category_id: null, active: true }] })
    expect(parsed.revision).toBe(3)
    expect(parsed.categories[0].active).toBe(1)
  })

  it.each([
    ['not an object', 'nope', 'invalid finance snapshot'],
    ['a bad revision', { ...emptySnapshot, revision: -1 }, 'invalid finance revision'],
    ['a missing table', { ...emptySnapshot, accounts: undefined }, 'invalid accounts data'],
    ['a non-object row', { ...emptySnapshot, accounts: [1] }, 'invalid row in accounts'],
    ['an unsupported value', { ...emptySnapshot, accounts: [{ id: 'a', name: { x: 1 } }] }, 'unsupported value in accounts.name'],
  ])('rejects %s', (_label, value, message) => {
    expect(() => parseCloudSnapshot(value)).toThrow(message)
  })
})

describe('loading and saving', () => {
  it('explains a database that cannot be reached, and passes other errors through', async () => {
    await expect(loadCloudSnapshot(clientReturning({ error: { message: 'x', code: 'PGRST002' } }))).rejects.toThrow('cannot reach its database')
    await expect(loadCloudSnapshot(clientReturning({ error: { message: 'boom' } }))).rejects.toThrow('Could not load your finance data: boom')
  })

  it('sends the expected revision and client version, and returns the new revision', async () => {
    const sql = await initSqlJs({ locateFile: () => createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm') })
    const before = new sql.Database(); before.run(schema)
    const after = new sql.Database(); after.run(schema); seedDefaults(after)
    const client = clientReturning({ data: 4 })
    expect(await saveCloudChanges(client, 3, before, after)).toBe(4)
    const [name, payload] = client.rpc.mock.calls[0]
    expect(name).toBe('finance_apply_changes')
    expect(payload.expected_revision).toBe(3)
    expect(payload.changes.client_api_version).toBe(CLIENT_API_VERSION)
    expect(payload.changes.accounts.upsert.map((row: { id: string }) => row.id)).toEqual(['CASH'])
    expect(payload.changes.categories.upsert.length).toBeGreaterThan(0)
    await expect(saveCloudChanges(clientReturning({ error: { message: 'FINANCE_OUTDATED' } }), 3, before, after)).rejects.toThrow('out of date')
    await expect(saveCloudChanges(clientReturning({ error: { message: 'FINANCE_CONFLICT: data changed in another session. Reload before saving.' } }), 3, before, after)).rejects.toBeInstanceOf(SyncConflictError)
    await expect(saveCloudChanges(clientReturning({ data: 'x' }), 3, before, after)).rejects.toThrow('invalid finance revision')
  })

  it('sends only rows that were added, changed or removed', async () => {
    const sql = await initSqlJs({ locateFile: () => createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm') })
    const before = new sql.Database(); before.run(schema); seedDefaults(before)
    const after = new sql.Database(); after.run(schema); seedDefaults(after)
    after.run("UPDATE categories SET name = 'Eating' WHERE id = 'category-dining'")
    after.run("DELETE FROM categories WHERE id = 'category-other'")
    const changes = getCloudChanges(before, after)
    expect(changes.categories.upsert.map((row) => row.id)).toEqual(['category-dining'])
    expect(changes.categories.delete).toEqual(['category-other'])
    expect(changes.transactions).toEqual({ upsert: [], delete: [] })
  })
})
