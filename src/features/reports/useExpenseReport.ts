import { useState, type FormEvent } from 'react'
import { categoryDescendantIds, isIsoDate } from '../../domain/models'
import { reportInsights, summarizeExpenseReport, type ReportType } from '../../domain/reports'
import { exportTransactionsCsv } from '../../data/transactions-csv'
import { todayIso } from '../../lib/dates'
import { currentPeriodYear, makePeriod, type PeriodMode } from '../../lib/period'
import { downloadFile } from '../../lib/format'
import { useFinance, useFinanceQuery } from '../../app/finance-context'

export type ExpenseReportFilters = {
  startDate: string
  endDate: string
  categoryId: string | null
  includeSubcategories: boolean
  /** Null means every account. */
  accountId: string | null
  /** Whether the report adds up spending or income. */
  type: ReportType
}
export const ALL_CATEGORIES = 'all'
export const UNCATEGORIZED = 'uncategorized'
export const ALL_ACCOUNTS = 'all'

/** Report filter form state and the derived report; owned by the app shell so filters survive navigation. */
export function useExpenseReport(mode: PeriodMode) {
  const { categories, clearNotice, showSuccess, showError } = useFinance()
  const periodStart = makePeriod(mode, currentPeriodYear(mode)).startDate
  const [reportStartDate, setReportStartDate] = useState(periodStart)
  const [reportEndDate, setReportEndDate] = useState(todayIso)
  const [reportCategoryId, setReportCategoryId] = useState(ALL_CATEGORIES)
  const [includeReportSubcategories, setIncludeReportSubcategories] = useState(true)
  const [reportAccountId, setReportAccountId] = useState(ALL_ACCOUNTS)
  const [reportType, setReportType] = useState<ReportType>('expense')
  const [reportFilters, setReportFilters] = useState<ExpenseReportFilters | null>(null)
  // Switching between expenses and income re-runs an already generated report, so the results never contradict the switch.
  const chooseReportType = (type: ReportType) => {
    setReportType(type)
    setReportFilters((filters) => filters ? { ...filters, type } : filters)
  }

  // Switching between financial and calendar year restarts the report from the new period's start.
  const [appliedPeriodStart, setAppliedPeriodStart] = useState(periodStart)
  if (appliedPeriodStart !== periodStart) {
    setAppliedPeriodStart(periodStart)
    setReportStartDate(periodStart)
    setReportEndDate(todayIso())
    setReportFilters(null)
  }
  const [reportError, setReportError] = useState('')

  const reportTransactions = useFinanceQuery((database) => reportFilters
    ? database.getExpenseReportTransactions(
      reportFilters.startDate,
      reportFilters.endDate,
      reportFilters.categoryId === null
        ? null
        : reportFilters.categoryId === UNCATEGORIZED
          ? []
          : reportFilters.includeSubcategories
            ? categoryDescendantIds(reportFilters.categoryId, database.getCategories())
            : [reportFilters.categoryId],
      reportFilters.accountId,
      reportFilters.type,
    )
    : [], [reportFilters])
  const reportSummary = summarizeExpenseReport(reportTransactions, categories, reportFilters?.type)
  const insights = reportFilters ? reportInsights(reportTransactions, reportFilters.startDate, reportFilters.endDate, reportFilters.type) : null

  function generateExpenseReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearNotice()
    setReportError('')
    if (!isIsoDate(reportStartDate) || !isIsoDate(reportEndDate) || reportStartDate > reportEndDate) {
      setReportError('Choose valid dates with the start date on or before the end date.')
      return
    }

    setReportFilters({
      startDate: reportStartDate,
      endDate: reportEndDate,
      categoryId: reportCategoryId === ALL_CATEGORIES ? null : reportCategoryId,
      includeSubcategories: includeReportSubcategories,
      accountId: reportAccountId === ALL_ACCOUNTS ? null : reportAccountId,
      type: reportType,
    })
  }

  function exportExpenseReport() {
    if (!reportFilters) return
    try {
      const csv = exportTransactionsCsv(reportTransactions)
      downloadFile(
        `${reportFilters.type}-report-${reportFilters.startDate}-to-${reportFilters.endDate}.csv`,
        new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      )
      showSuccess(`Filtered ${reportFilters.type} report exported without account numbers.`)
    } catch (error) {
      showError(error)
    }
  }

  return {
    reportStartDate, setReportStartDate, reportEndDate, setReportEndDate,
    setReportRange: (start: string, end: string) => { setReportStartDate(start); setReportEndDate(end) },
    reportType, setReportType: chooseReportType, reportAccountId, setReportAccountId, reportCategoryId, setReportCategoryId, includeReportSubcategories, setIncludeReportSubcategories,
    reportFilters, reportError, reportTransactions, reportSummary, insights,
    generateExpenseReport, exportExpenseReport,
  }
}

export type ExpenseReport = ReturnType<typeof useExpenseReport>
