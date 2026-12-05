import { useRef, useState } from 'react'
import { Download, Plus, Search, X } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { accountLabel, type Transaction, type TransactionType } from '../../domain/models'
import { useFinance, useFinanceQuery } from '../../app/finance-context'
import { makePeriod, monthPeriod, periodMonths, periodYearOptions, type Period } from '../../lib/period'
import { downloadFile } from '../../lib/format'
import { exportTransactionsCsv } from '../../data/transactions-csv'
import { EmptyState } from '../../components/EmptyState'
import { SegmentedControl, type SegmentedOption } from '../../components/SegmentedControl'
import { TransactionTable } from '../../components/TransactionTable'

type TypeFilter = 'all' | TransactionType
const TYPE_FILTERS: Array<SegmentedOption<TypeFilter>> = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expenses', tone: 'expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfers' },
]

export function TransactionsPage({ period, onYearChange, onOpenForm }: {
  period: Period
  onYearChange: (year: number) => void
  /** null = new transaction, otherwise the transaction to edit. The form itself is the dialog rendered by the app shell. */
  onOpenForm: (transaction: Transaction | null) => void
}) {
  const { database, accounts, categories, showSuccess, showError } = useFinance()
  const [searchParams, setSearchParams] = useSearchParams()
  const accountId = searchParams.get('account')
  const selectedAccount = accounts.find((account) => account.id === accountId)
  const accountUnavailable = accountId !== null && !selectedAccount
  const [transactionSearch, setTransactionSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const clearSearch = () => { setTransactionSearch(''); searchRef.current?.focus() }
  const [month, setMonth] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const months = periodMonths(period)
  // A month from another year or period mode no longer applies once the period changes, which falls back to the whole period.
  const activeMonth = months.includes(month) ? month : ''
  const range = activeMonth ? monthPeriod(activeMonth) : period
  const type = typeFilter === 'all' ? null : typeFilter
  const transactions = useFinanceQuery((db) => db.getTransactions(range.startDate, range.endDate, transactionSearch, type, accountId), [range.startDate, range.endDate, transactionSearch, type, accountId])

  const exportLabel = `${activeMonth ? range.label : period.label}${type ? ` ${TYPE_FILTERS.find((item) => item.value === typeFilter)?.label.toLowerCase()}` : ''}`

  function exportYearCsv() {
    try {
      const csv = exportTransactionsCsv(database.getTransactions(range.startDate, range.endDate, '', type, accountId))
      const fileLabel = activeMonth || (period.mode === 'financial' ? `fy${period.year}-${String(period.year + 1).slice(2)}` : String(period.year))
      downloadFile(`transactions-${fileLabel}${type ? `-${type}` : ''}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      showSuccess(`${exportLabel} exported. Account numbers are not included.`)
    } catch (error) {
      showError(error)
    }
  }

  return (
            <>
              <section className="page-heading">
                <div><p className="eyebrow">DAILY MONEY MOVEMENT</p><h1>Transactions</h1><p className="page-subtitle">Track spending, income, and transfers between accounts.</p></div>
                <button className="button button-primary desktop-only" onClick={() => onOpenForm(null)}><Plus size={16} /> Add transaction</button>
              </section>
              <section className="panel table-panel">
                <div className="list-toolbar">
                  <div className="list-title"><h2>All transactions</h2><span className="count-pill">{transactions.length}</span></div>
                  <div className="toolbar-controls">
                    <label className="search-field"><Search size={16} /><input ref={searchRef} value={transactionSearch} onChange={(event) => setTransactionSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape' && transactionSearch) { event.stopPropagation(); clearSearch() } }} placeholder="Search descriptions" aria-label="Search descriptions" />{transactionSearch && <button type="button" className="search-clear" aria-label="Clear search" onClick={clearSearch}><X size={14} /></button>}</label>
                    <select className="year-select" aria-label="Period" value={period.year} onChange={(event) => onYearChange(Number(event.target.value))}>{periodYearOptions(period.mode).map((value) => <option key={value} value={value}>{makePeriod(period.mode, value).label}</option>)}</select>
                    <select className="year-select" aria-label="Month" value={activeMonth} onChange={(event) => setMonth(event.target.value)}>
                      <option value="">All months</option>
                      {months.map((value) => <option key={value} value={value}>{monthPeriod(value).label}</option>)}
                    </select>
                    <select className="year-select" aria-label="Account" value={accountUnavailable ? 'unavailable' : accountId === null ? '' : `account:${accountId}`} onChange={(event) => {
                      const next = new URLSearchParams(searchParams)
                      if (event.target.value.startsWith('account:')) next.set('account', event.target.value.slice('account:'.length))
                      else next.delete('account')
                      setSearchParams(next)
                    }}>
                      <option value="">All accounts</option>
                      {accountUnavailable && <option value="unavailable" disabled>Unavailable account</option>}
                      {accounts.map((account) => <option key={account.id} value={`account:${account.id}`}>{accountLabel(account)}{account.status === 'inactive' ? ' (inactive)' : ''}</option>)}
                    </select>
                    <button className="button button-secondary" disabled={accountUnavailable} onClick={exportYearCsv}><Download size={15} /> Export {exportLabel}</button>
                  </div>
                </div>
                <div className="type-filter"><SegmentedControl options={TYPE_FILTERS} value={typeFilter} onChange={setTypeFilter} label="Transaction type" /></div>
                {accountUnavailable ? <EmptyState>This account is unavailable. Choose another account or select All accounts.</EmptyState> : transactions.length ? <TransactionTable transactions={transactions} accounts={accounts} categories={categories} onEdit={(item) => onOpenForm(item)} /> : <EmptyState>No transactions match these filters.</EmptyState>}
              </section>
            </>
  )
}
