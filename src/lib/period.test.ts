import { describe, expect, it } from 'vitest'
import { currentPeriodYear, makePeriod, monthPeriod, rangePresets, shiftMonth } from './period'

describe('periods', () => {
  it('builds calendar and Indian financial years', () => {
    expect(makePeriod('calendar', 2026)).toMatchObject({ startDate: '2026-01-01', endDate: '2026-12-31', label: '2026' })
    expect(makePeriod('financial', 2026)).toMatchObject({ startDate: '2026-04-01', endDate: '2027-03-31', label: 'FY 2026–27' })
    expect(makePeriod('financial', 2099).label).toBe('FY 2099–00')
  })

  it('puts January to March in the financial year that started the previous April', () => {
    expect(currentPeriodYear('financial', new Date(2026, 2, 31))).toBe(2025) // 31 Mar 2026
    expect(currentPeriodYear('financial', new Date(2026, 3, 1))).toBe(2026) // 1 Apr 2026
    expect(currentPeriodYear('calendar', new Date(2026, 2, 31))).toBe(2026)
  })

})

describe('single month', () => {
  it('covers the whole month, including leap February', () => {
    expect(monthPeriod('2026-11')).toEqual({ startDate: '2026-11-01', endDate: '2026-11-30', label: 'November 2026' })
    expect(monthPeriod('2028-02').endDate).toBe('2028-02-29')
  })

  it('moves across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2025-12', 1)).toBe('2026-01')
  })

  it('builds the quick report ranges for a financial year and for a calendar year', () => {
    const ranges = (mode: 'financial' | 'calendar', today: Date) => Object.fromEntries(rangePresets(mode, today).map((preset) => [preset.id, `${preset.startDate}..${preset.endDate}`]))
    expect(ranges('financial', new Date(2026, 10, 29))).toEqual({
      'this-week': '2026-11-23..2026-11-29', 'last-week': '2026-11-16..2026-11-22',
      'this-month': '2026-11-01..2026-11-29', 'last-month': '2026-10-01..2026-10-31', 'last-3-months': '2026-08-01..2026-10-31',
      ytd: '2026-04-01..2026-11-29', 'last-year': '2025-04-01..2026-03-31',
    })
    expect(ranges('calendar', new Date(2026, 10, 29))).toMatchObject({ ytd: '2026-01-01..2026-11-29', 'last-year': '2025-01-01..2025-12-31' })
    // January belongs to the financial year that started the previous April, and "last 3 months" crosses the year end
    expect(ranges('financial', new Date(2027, 0, 15))).toMatchObject({ ytd: '2026-04-01..2027-01-15', 'last-3-months': '2026-10-01..2026-12-31', 'last-month': '2026-12-01..2026-12-31' })
    // Weeks run Monday to Sunday: on a Monday "this week" is just today, and "last week" is the full week before
    expect(ranges('calendar', new Date(2026, 10, 30))).toMatchObject({ 'this-week': '2026-11-30..2026-11-30', 'last-week': '2026-11-23..2026-11-29' })
    // and a week can start in the previous month or year
    expect(ranges('calendar', new Date(2027, 0, 2))).toMatchObject({ 'this-week': '2026-12-28..2027-01-02', 'last-week': '2026-12-21..2026-12-27' })
    expect(rangePresets('financial').some((preset) => preset.id === 'this-year')).toBe(false)
    expect(rangePresets('financial').find((preset) => preset.id === 'last-year')?.label).toBe('Last FY')
    expect(rangePresets('calendar').find((preset) => preset.id === 'last-year')?.label).toBe('Last year')
  })

  it('can make the year choice run to the end of the year instead of to today', () => {
    const whole = rangePresets('financial', new Date(2026, 10, 29), { wholeYear: true })
    expect(whole.find((preset) => preset.id === 'this-year')).toMatchObject({ label: 'This FY', startDate: '2026-04-01', endDate: '2027-03-31' })
    expect(whole.some((preset) => preset.id === 'ytd')).toBe(false)
    expect(rangePresets('calendar', new Date(2026, 10, 29), { wholeYear: true }).find((preset) => preset.id === 'this-year')?.label).toBe('This year')
  })
})
