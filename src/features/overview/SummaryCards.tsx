import { useId, useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Wallet } from 'lucide-react'
import { useFinance } from '../../app/finance-context'
import { formatRupees, type YearSummary } from '../../domain/models'
import { monthlyNetWorth } from '../../domain/networth'
import { percentChange } from '../../domain/overview'
import { monthPeriod, shiftMonth } from '../../lib/period'
import { AnimatedRupees } from '../../components/AnimatedRupees'
import { Delta } from './Delta'

export function SummaryCards({ month, summary, previous }: { month: string; summary: YearSummary; previous: YearSummary }) {
  const [breakdownExpanded, setBreakdownExpanded] = useState(false)
  const breakdownId = useId()
  const { accounts, deposits, allTransactions } = useFinance()
  const transactions = allTransactions()
  const points = useMemo(
    () => monthlyNetWorth({ accounts, transactions, deposits, endMonth: month, months: 2 }),
    [accounts, transactions, deposits, month],
  )
  const latest = points[points.length - 1]
  const lastMonthEnd = points[points.length - 2]
  const netWorthChange = latest.totalPaise - lastMonthEnd.totalPaise
  const against = monthPeriod(shiftMonth(month, -1)).label.split(' ')[0]

  return (
    <section className="metric-grid">
      <article className="metric-card net-worth-card">
        <div className="net-worth-summary">
          <div className="metric-label"><span className="metric-icon green"><Wallet size={18} /></span> Net worth</div>
          <strong><AnimatedRupees paise={latest.totalPaise} /></strong>
          <small className={`delta ${netWorthChange >= 0 ? 'good' : 'bad'}`}>{netWorthChange >= 0 ? '▲' : '▼'} {formatRupees(Math.abs(netWorthChange))} vs {against} end</small>
        </div>
        <div className="net-worth-breakdown">
          <button type="button" className="net-worth-toggle" aria-expanded={breakdownExpanded} aria-controls={breakdownId} onClick={() => setBreakdownExpanded((expanded) => !expanded)}>
            {breakdownExpanded ? 'Hide breakdown' : 'View breakdown'}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          <div id={breakdownId} className="net-worth-breakdown-content">
            <div className="net-worth-breakdown-title">{monthPeriod(month).label} end balances</div>
            <dl>
              <div><dt><span className="balance-dot cash" aria-hidden="true" />Cash</dt><dd>{formatRupees(latest.cashPaise)}</dd></div>
              <div><dt><span className="balance-dot savings" aria-hidden="true" />SB savings</dt><dd>{formatRupees(latest.savingsPaise)}</dd></div>
              <div><dt><span className="balance-dot deposits" aria-hidden="true" />FD principal</dt><dd>{formatRupees(latest.fixedDepositsPaise)}</dd></div>
            </dl>
          </div>
        </div>
      </article>
      <article className="metric-card">
        <div className="metric-label"><span className="metric-icon blue"><ArrowDownLeft size={18} /></span> Income</div>
        <strong title="Transfers between your accounts are not counted as income"><AnimatedRupees paise={summary.incomePaise} /></strong>
        <Delta percent={percentChange(summary.incomePaise, previous.incomePaise)} against={against} goodWhen="up" />
      </article>
      <article className="metric-card">
        <div className="metric-label"><span className="metric-icon coral"><ArrowUpRight size={18} /></span> Expenses</div>
        <strong><AnimatedRupees paise={summary.expensePaise} /></strong>
        <Delta percent={percentChange(summary.expensePaise, previous.expensePaise)} against={against} goodWhen="down" />
      </article>
    </section>
  )
}
