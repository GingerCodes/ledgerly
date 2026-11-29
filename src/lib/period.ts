export type PeriodMode = 'calendar' | 'financial'

export interface Period {
  mode: PeriodMode
  /** The year the period starts in: for the Indian financial year 2026-27 this is 2026. */
  year: number
  /** Inclusive ISO dates. */
  startDate: string
  endDate: string
  label: string
}

/** Calendar year (1 Jan to 31 Dec) or the Indian financial year (1 Apr to 31 Mar) starting in `year`. */
export function makePeriod(mode: PeriodMode, year: number): Period {
  if (mode === 'calendar') {
    return { mode, year, startDate: `${year}-01-01`, endDate: `${year}-12-31`, label: String(year) }
  }
  return {
    mode,
    year,
    startDate: `${year}-04-01`,
    endDate: `${year + 1}-03-31`,
    label: `FY ${year}–${String(year + 1).slice(2)}`,
  }
}

/** The period containing `today`. January to March belongs to the financial year that started the previous April. */
export function currentPeriodYear(mode: PeriodMode, today = new Date()): number {
  const year = today.getFullYear()
  return mode === 'financial' && today.getMonth() < 3 ? year - 1 : year
}

/** The saved preference (Settings → Account); anything unset or unknown means the Indian financial year. */
export function parsePeriodMode(value: unknown): PeriodMode {
  return value === 'calendar' ? 'calendar' : 'financial'
}

/** A single calendar month, `month` is `YYYY-MM`. */
export function monthPeriod(month: string): { startDate: string; endDate: string; label: string } {
  const [year, number] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const label = new Date(Date.UTC(year, number - 1, 1)).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return { startDate: `${month}-01`, endDate: `${month}-${String(lastDay).padStart(2, '0')}`, label }
}

/** The month `delta` months after `month` (negative goes back). */
export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, number - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}


export interface RangePreset { id: string; label: string; startDate: string; endDate: string }

const isoOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/**
 * Ready-made report ranges. "Year" means the user's year view: the Indian financial year (April to March) or the calendar year.
 * "Last 3 months" is the three most recent complete months, like "Last month" is the most recent complete one. Weeks run Monday to Sunday.
 * The year choice ends today (so a report's daily average only counts days that have happened); with `wholeYear` it runs to the end of the year instead, which suits a list of transactions that may include future-dated ones.
 */
export function rangePresets(mode: PeriodMode, today = new Date(), { wholeYear = false } = {}): RangePreset[] {
  const todayIso = isoOf(today)
  const thisMonth = todayIso.slice(0, 7)
  const thisYear = makePeriod(mode, currentPeriodYear(mode, today))
  const lastYear = makePeriod(mode, thisYear.year - 1)
  const year = mode === 'financial' ? 'FY' : 'year'
  const sinceMonday = (today.getDay() + 6) % 7
  const day = (offset: number) => isoOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset))
  return [
    { id: 'this-week', label: 'This week', startDate: day(-sinceMonday), endDate: todayIso },
    { id: 'last-week', label: 'Last week', startDate: day(-sinceMonday - 7), endDate: day(-sinceMonday - 1) },
    { id: 'this-month', label: 'This month', startDate: monthPeriod(thisMonth).startDate, endDate: todayIso },
    { id: 'last-month', label: 'Last month', startDate: monthPeriod(shiftMonth(thisMonth, -1)).startDate, endDate: monthPeriod(shiftMonth(thisMonth, -1)).endDate },
    { id: 'last-3-months', label: 'Last 3 months', startDate: monthPeriod(shiftMonth(thisMonth, -3)).startDate, endDate: monthPeriod(shiftMonth(thisMonth, -1)).endDate },
    wholeYear
      ? { id: 'this-year', label: `This ${year}`, startDate: thisYear.startDate, endDate: thisYear.endDate }
      : { id: 'ytd', label: 'Year to date', startDate: thisYear.startDate, endDate: todayIso },
    { id: 'last-year', label: `Last ${year}`, startDate: lastYear.startDate, endDate: lastYear.endDate },
  ]
}
