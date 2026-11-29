// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { memo, useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SyncConflictError } from '../data/cloud-sync'
import type { FinanceDatabase } from '../data/finance-database'
import { RECHECK_AFTER_MS, FinanceProvider } from './FinanceProvider'
import { useFinance, useNotice } from './finance-context'

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-29T10:00:00Z')) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

function stub(refresh: () => Promise<boolean>) {
  const reads = vi.fn(() => [])
  const database = { getAccounts: reads, getCategories: reads, getFixedDeposits: reads, getBalanceSnapshots: reads, getAllTransactions: vi.fn(() => []), refreshFromServer: vi.fn(refresh) }
  return { database: database as unknown as FinanceDatabase, refreshFromServer: database.refreshFromServer, getAllTransactions: database.getAllTransactions, reads }
}

const probe: { runAction?: ReturnType<typeof useFinance>['runAction'] } = {}
function Probe() {
  const finance = useFinance()
  const notice = useNotice()
  useEffect(() => { probe.runAction = finance.runAction })
  return <p>{notice.success || notice.error || 'quiet'}</p>
}

const comeBack = (afterMs: number) => {
  vi.setSystemTime(Date.now() + afterMs)
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
}

describe('FinanceProvider', () => {
  it('checks for changes from another device when the tab comes back after a while, and says so when there were some', async () => {
    const { database, refreshFromServer, reads } = stub(async () => true)
    render(<FinanceProvider database={database}><Probe /></FinanceProvider>)
    const readsAtStart = reads.mock.calls.length
    comeBack(RECHECK_AFTER_MS + 1000)
    expect(refreshFromServer).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Updated with changes made on another device.')).toBeTruthy()
    expect(reads.mock.calls.length).toBeGreaterThan(readsAtStart) // the screens re-read the data
  })

  it('does not check again straight away, nor when the tab is hidden', () => {
    const { database, refreshFromServer } = stub(async () => false)
    render(<FinanceProvider database={database}><Probe /></FinanceProvider>)
    comeBack(5_000)
    expect(refreshFromServer).not.toHaveBeenCalled()
    comeBack(RECHECK_AFTER_MS)
    expect(refreshFromServer).toHaveBeenCalledTimes(1)
    comeBack(1_000)
    expect(refreshFromServer).toHaveBeenCalledTimes(1)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    vi.setSystemTime(Date.now() + 10 * RECHECK_AFTER_MS)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(refreshFromServer).toHaveBeenCalledTimes(1)
  })

  it('stays quiet when the background check fails (offline)', async () => {
    const { database, refreshFromServer } = stub(async () => { throw new Error('offline') })
    render(<FinanceProvider database={database}><Probe /></FinanceProvider>)
    comeBack(RECHECK_AFTER_MS + 1000)
    await act(async () => { await refreshFromServer.mock.results[0].value.catch(() => undefined) })
    expect(screen.getByText('quiet')).toBeTruthy()
  })

  it('re-reads the data after a save lost to another device, and shows the explanation', async () => {
    const { database, reads } = stub(async () => false)
    render(<FinanceProvider database={database}><Probe /></FinanceProvider>)
    const readsAtStart = reads.mock.calls.length
    await act(async () => { await probe.runAction!(async () => { throw new SyncConflictError() }, 'ok').catch(() => undefined) })
    expect(screen.getByText(/changed on another device/)).toBeTruthy()
    expect(reads.mock.calls.length).toBeGreaterThan(readsAtStart)
  })

  it('a new message re-renders only the banner, not the screens that read the data', async () => {
    const { database } = stub(async () => false)
    const renders = { screen: 0, banner: 0 }
    const Screen = memo(function Screen() { useFinance(); useEffect(() => { renders.screen += 1 }); return <p>screen</p> })
    function Banner() { const notice = useNotice(); useEffect(() => { renders.banner += 1 }); return <p>{notice.success || 'no message'}</p> }
    function Buttons() { const { showSuccess } = useFinance(); return <button onClick={() => showSuccess('Saved!')}>say</button> }
    render(<FinanceProvider database={database}><Screen /><Banner /><Buttons /></FinanceProvider>)
    const before = { ...renders }
    await act(async () => { screen.getByRole('button', { name: 'say' }).click() })
    expect(screen.getByText('Saved!')).toBeTruthy()
    expect(renders.banner).toBeGreaterThan(before.banner)
    expect(renders.screen).toBe(before.screen)
  })

  it('reads every transaction once per change, however many screens ask', async () => {
    const { database, getAllTransactions } = stub(async () => false)
    function Asker() { useFinance().allTransactions(); return null }
    function Trigger() { const { refresh } = useFinance(); return <button onClick={refresh}>change</button> }
    render(<FinanceProvider database={database}><Asker /><Asker /><Asker /><Trigger /></FinanceProvider>)
    expect(getAllTransactions).toHaveBeenCalledTimes(1) // three screens asked, one read
    await act(async () => { screen.getByRole('button', { name: 'change' }).click() })
    expect(getAllTransactions).toHaveBeenCalledTimes(2) // one more for the change
  })
})
