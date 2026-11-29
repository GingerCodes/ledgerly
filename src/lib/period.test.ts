import { describe, expect, it } from 'vitest'
import { currentPeriodYear, makePeriod, monthPeriod, periodMonths, periodYearOptions, shiftMonth } from './period'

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

  it('lists the newest periods first', () => {
    expect(periodYearOptions('financial', 3, new Date(2026, 0, 15))).toEqual([2025, 2024, 2023])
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

  it('lists the months a period covers, April to March for a financial year', () => {
    expect(periodMonths(makePeriod('financial', 2026))).toEqual(['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'])
    expect(periodMonths(makePeriod('calendar', 2026))).toHaveLength(12)
    expect(periodMonths(makePeriod('calendar', 2026))[0]).toBe('2026-01')
  })
})
