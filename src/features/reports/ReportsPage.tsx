import { ChartNoAxesCombined } from 'lucide-react'
import { accountLabel, categoryPath, type Transaction } from '../../domain/models'
import { useFinance } from '../../app/finance-context'
import { ComboBox } from '../../components/ComboBox'
import { EmptyState } from '../../components/EmptyState'
import type { ReportType } from '../../domain/reports'
import { DateRangePicker } from '../../components/DateRangePicker'
import { rangePresets, type PeriodMode } from '../../lib/period'
import { SegmentedControl, type SegmentedOption } from '../../components/SegmentedControl'
import { ALL_ACCOUNTS, ALL_CATEGORIES, UNCATEGORIZED, type ExpenseReport } from './useExpenseReport'
import { ReportResults } from './ReportResults'

const REPORT_TYPES: Array<SegmentedOption<ReportType>> = [
  { value: 'expense', label: 'Expenses', tone: 'expense' },
  { value: 'income', label: 'Income' },
]

export function ReportsPage({ report, mode, onEditTransaction }: {
  report: ExpenseReport
  /** The user's year view, which decides what "this year" means. */
  mode: PeriodMode
  onEditTransaction: (transaction: Transaction) => void
}) {
  const { accounts, categories } = useFinance()
  const {
    reportStartDate, reportEndDate, setReportRange,
    reportType, setReportType, reportAccountId, setReportAccountId, reportCategoryId, setReportCategoryId, includeReportSubcategories, setIncludeReportSubcategories,
    reportFilters, reportError, generateExpenseReport,
  } = report

  return (
    <>
              <section className="page-heading">
                <div>
                  <p className="eyebrow">SPENDING &amp; INCOME ANALYSIS</p>
                  <h1>Reports</h1>
                  <p className="page-subtitle">Summarize spending or income by category for any date range and account.</p>
                </div>
              </section>
              <section className="panel report-filter-panel">
                <form onSubmit={generateExpenseReport}>
                  <div className="report-filter-grid">
                    <div className="report-type">
                      <SegmentedControl options={REPORT_TYPES} value={reportType} onChange={setReportType} label="Report on" />
                    </div>
                    <div className="report-range"><DateRangePicker label="Period" startDate={reportStartDate} endDate={reportEndDate} presets={rangePresets(mode)} onChange={setReportRange} /></div>
                    <label>Account
                      <select value={reportAccountId} onChange={(event) => setReportAccountId(event.target.value)}>
                        <option value={ALL_ACCOUNTS}>All accounts</option>
                        {accounts.map((account) => <option key={account.id} value={account.id}>{accountLabel(account)}</option>)}
                      </select>
                    </label>
                    <ComboBox label="Category" options={[{ id: ALL_CATEGORIES, label: 'All categories' }, { id: UNCATEGORIZED, label: 'Uncategorized' }, ...categories.map((category) => ({ id: category.id, label: categoryPath(category.id, categories) })).sort((first, second) => first.label.localeCompare(second.label))]} value={reportCategoryId} onChange={setReportCategoryId} placeholder="Search categories" />
                    <label className="report-checkbox">
                      <input
                        type="checkbox"
                        checked={includeReportSubcategories}
                        disabled={reportCategoryId === ALL_CATEGORIES || reportCategoryId === UNCATEGORIZED}
                        onChange={(event) => setIncludeReportSubcategories(event.target.checked)}
                      />
                      Include subcategories
                    </label>
                    <button className="button button-primary report-generate" type="submit"><ChartNoAxesCombined size={17} /> Generate report</button>
                  </div>
                  {reportError && <p className="form-error report-error" role="alert">{reportError}</p>}
                </form>
              </section>
              {reportFilters ? <ReportResults filters={reportFilters} report={report} onEditTransaction={onEditTransaction} /> : (
                <section className="panel report-empty"><EmptyState>Choose what to report on and a period, then generate a report.</EmptyState></section>
              )}
              <p className="report-footnote">A report covers either expenses or income. Transfers between your accounts are never included; date boundaries are inclusive.</p>
    </>
  )
}
