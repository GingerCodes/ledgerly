// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DateRangePicker } from './DateRangePicker'

afterEach(cleanup)
const presets = [
  { id: 'last-month', label: 'Last month', startDate: '2026-10-01', endDate: '2026-10-31' },
  { id: 'ytd', label: 'Year to date', startDate: '2026-04-01', endDate: '2026-11-29' },
]
const setup = (startDate = '2026-04-01', endDate = '2026-11-29') => {
  const onChange = vi.fn()
  render(<DateRangePicker label="Period" startDate={startDate} endDate={endDate} presets={presets} onChange={onChange} />)
  return onChange
}

describe('DateRangePicker', () => {
  it('shows the range and names the matching quick period', () => {
    setup()
    const trigger = screen.getByRole('button', { name: /Period/ })
    expect(trigger.textContent).toContain('1 Apr 2026 – 29 Nov 2026')
    expect(trigger.textContent).toContain('Year to date')
  })

  it('picks a quick period in one tap and closes', () => {
    const onChange = setup()
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    expect(screen.getByRole('radio', { name: 'Year to date' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: 'Last month' }))
    expect(onChange).toHaveBeenCalledWith('2026-10-01', '2026-10-31')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers exact dates under Custom, and treats unmatched dates as custom', () => {
    const onChange = setup('2026-05-03', '2026-06-09')
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    expect(screen.getByRole('radio', { name: 'Custom' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-06-20' } })
    expect(onChange).toHaveBeenCalledWith('2026-05-03', '2026-06-20')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps Custom open when chosen from a quick period', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))
    expect(screen.getByLabelText('From')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('moves focus into the panel on open and back to the field on Escape', () => {
    setup()
    const trigger = screen.getByRole('button', { name: /Period/ })
    fireEvent.click(trigger)
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Year to date' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(document.activeElement).toBe(trigger)
  })

  it('arrow keys browse the quick periods without choosing or closing', () => {
    const onChange = setup()
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Year to date' }), { key: 'ArrowLeft' })
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Last month' }))
  })

  it('explains an inverted custom range straight away', () => {
    setup('2026-09-01', '2026-08-01')
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    expect(screen.getByRole('alert').textContent).toContain('start date on or before')
  })
})
