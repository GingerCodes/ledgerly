import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SyncConflictError } from '../data/cloud-sync'
import type { FinanceDatabase } from '../data/finance-database'
import type { Transaction } from '../domain/models'
import { FinanceContext, NoticeContext, type FinanceContextValue, type NoticeState } from './finance-context'

const NO_NOTICE: NoticeState = { error: '', success: '' }
/** Coming back to the app checks the server for changes made elsewhere, at most this often. */
export const RECHECK_AFTER_MS = 60_000

export function FinanceProvider({ database, children }: { database: FinanceDatabase; children: ReactNode }) {
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState<NoticeState>(NO_NOTICE)

  const refresh = useCallback(() => setRevision((key) => key + 1), [])
  const clearNotice = useCallback(() => setNotice(NO_NOTICE), [])
  const showSuccess = useCallback((message: string) => setNotice({ error: '', success: message }), [])
  const showError = useCallback((error: unknown) => {
    setNotice({ error: error instanceof Error ? error.message : 'The requested action failed.', success: '' })
  }, [])
  const runAction = useCallback(async (action: () => Promise<unknown>, success: string) => {
    setNotice(NO_NOTICE)
    try {
      await action()
      refresh()
      setNotice({ error: '', success })
    } catch (error) {
      // The data was reloaded from the server after the conflict, so the screens must show it too.
      if (error instanceof SyncConflictError) refresh()
      showError(error)
      throw error
    }
  }, [refresh, showError])

  // Another device may have saved while this one sat in the background: look again when the tab comes back into view or the network returns.
  const lastCheck = useRef(0)
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck.current < RECHECK_AFTER_MS) return
      lastCheck.current = Date.now()
      database.refreshFromServer().then((changed) => {
        if (changed) { refresh(); setNotice({ error: '', success: 'Updated with changes made on another device.' }) }
      }).catch(() => undefined) // offline or a hiccup: the next return to the app tries again
    }
    lastCheck.current = Date.now() // the data was loaded moments ago
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
    }
  }, [database, refresh])

  const data = useMemo(() => {
    const cache: { everything?: Transaction[] } = {}
    return {
      revision,
      accounts: database.getAccounts(),
      categories: database.getCategories(),
      deposits: database.getFixedDeposits(),
      snapshots: database.getBalanceSnapshots(),
      // Read on first use after each change, then shared: several screens need the full list.
      allTransactions: () => (cache.everything ??= database.getAllTransactions()),
    }
  }, [database, revision])

  // Depends only on the data and on callbacks that never change, so a new message does not give consumers a new value.
  const value = useMemo<FinanceContextValue>(
    () => ({ database, ...data, refresh, runAction, showSuccess, showError, clearNotice }),
    [database, data, refresh, runAction, showSuccess, showError, clearNotice],
  )
  return (
    <FinanceContext.Provider value={value}>
      <NoticeContext.Provider value={notice}>{children}</NoticeContext.Provider>
    </FinanceContext.Provider>
  )
}
