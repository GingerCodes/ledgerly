import { useRef, useState } from 'react'
import { Download, Plus, Search, X } from 'lucide-react'
import { type Transaction, type TransactionType } from '../../domain/models'
import { useFinance, useFinanceQuery } from '../../app/finance-context'
import { currentPeriodYear, makePeriod, rangePresets, type PeriodMode } from '../../lib/period'
import { formatShortDate } from '../../lib/dates'
import { downloadFile } from '../../lib/format'
import { exportTransactionsCsv } from '../../data/transactions-csv'
import { DateRangePicker } from '../../components/DateRangePicker'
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

export function TransactionsPage({ mode, onOpenForm }: {
  /** The user's year view, which decides what "this year" means. */
  mode: PeriodMode
  /** null = new transaction, otherwise the transaction to edit. The form itself is the dialog rendered by the app shell. */
  onOpenForm: (transaction: Transaction | null) => void
}) {
  const { database, accounts, categories, showSuccess, showError } = useFinance()
  const [transactionSearch, setTransactionSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const clearSearch = () => { setTransactionSearch(''); searchRef.current?.focus() }
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  // Until a period is chosen the list shows the whole current year (financial or calendar, per the user's setting).
  const currentYear = makePeriod(mode, currentPeriodYear(mode))
  const [chosen, setChosen] = useState<{ startDate: string; endDate: string } | null>(null)
  const range = chosen ?? currentYear
  const presets = rangePresets(mode, undefined, { wholeYear: true })
  const type = typeFilter === 'all' ? null : typeFilter
  const valid = range.startDate !== '' && range.endDate !== '' && range.startDate <= range.endDate
  const transactions = useFinanceQuery((db) => valid ? db.getTransactions(range.startDate, range.endDate, transactionSearch, type) : [], [valid, range.startDate, range.endDate, transactionSearch, type])

  const rangeLabel = presets.find((preset) => preset.startDate === range.startDate && preset.endDate === range.endDate)?.label ?? `${formatShortDate(range.startDate)} – ${formatShortDate(range.endDate)}`
  const exportLabel = `${rangeLabel}${type ? ` ${TYPE_FILTERS.find((item) => item.value === typeFilter)?.label.toLowerCase()}` : ''}`

  function exportCsv() {
    try {
      const csv = exportTransactionsCsv(database.getTransactions(range.startDate, range.endDate, '', type))
      downloadFile(`transactions-${range.startDate}-to-${range.endDate}${type ? `-${type}` : ''}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }))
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
                    <div className="txn-range"><DateRangePicker label="Period" startDate={range.startDate} endDate={range.endDate} presets={presets} onChange={(startDate, endDate) => setChosen({ startDate, endDate })} /></div>
                    <button className="button button-secondary" onClick={exportCsv}><Download size={15} /> Export {exportLabel}</button>
                  </div>
                </div>
                <div className="type-filter"><SegmentedControl options={TYPE_FILTERS} value={typeFilter} onChange={setTypeFilter} label="Transaction type" /></div>
                {transactions.length ? <TransactionTable transactions={transactions} accounts={accounts} categories={categories} onEdit={(item) => onOpenForm(item)} /> : <EmptyState>{valid ? 'No transactions match these filters.' : 'Choose a valid period: the start date must be on or before the end date.'}</EmptyState>}
              </section>
            </>
  )
}
