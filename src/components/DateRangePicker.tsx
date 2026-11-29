import { useEffect, useId, useRef, useState } from 'react'
import { CalendarRange, ChevronDown } from 'lucide-react'
import type { RangePreset } from '../lib/period'
import { formatShortDate } from '../lib/dates'
import { ChoiceChips } from './ChoiceChips'

const CUSTOM = 'custom'

/** One field that shows a date range. Opening it offers ready-made periods, or exact dates under "Custom". */
export function DateRangePicker({ label, startDate, endDate, presets, onChange }: {
  label: string
  startDate: string
  endDate: string
  presets: RangePreset[]
  onChange: (startDate: string, endDate: string) => void
}) {
  const baseId = useId()
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const match = presets.find((preset) => preset.startDate === startDate && preset.endDate === endDate)
  const chosen = custom || !match ? CUSTOM : match.id
  const valid = startDate && endDate && startDate <= endDate

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  const choose = (id: string) => {
    if (id === CUSTOM) { setCustom(true); return }
    const preset = presets.find((item) => item.id === id)
    if (!preset) return
    setCustom(false)
    onChange(preset.startDate, preset.endDate)
    setOpen(false)
  }

  return (
    <div className="range-picker" ref={root} onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) } }}>
      <span id={`${baseId}-label`}>{label}</span>
      <button type="button" className="range-trigger" aria-haspopup="dialog" aria-expanded={open} aria-labelledby={`${baseId}-label ${baseId}-value`} onClick={() => setOpen((value) => !value)}>
        <CalendarRange size={18} aria-hidden="true" />
        <span id={`${baseId}-value`} className="range-value">
          {valid ? `${formatShortDate(startDate)} – ${formatShortDate(endDate)}` : 'Choose dates'}
          {match && !custom && <small>{match.label}</small>}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="range-popover" role="dialog" aria-label={label}>
          <span id={`${baseId}-presets`} className="sr-only">Quick periods</span>
          <ChoiceChips options={[...presets.map((preset) => ({ id: preset.id, label: preset.label })), { id: CUSTOM, label: 'Custom' }]} value={chosen} onChange={choose} labelledBy={`${baseId}-presets`} />
          {chosen === CUSTOM && (
            <div className="range-custom">
              <label>From<input type="date" required max={endDate || undefined} value={startDate} onChange={(event) => onChange(event.target.value, endDate)} /></label>
              <label>To<input type="date" required min={startDate || undefined} value={endDate} onChange={(event) => onChange(startDate, event.target.value)} /></label>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
