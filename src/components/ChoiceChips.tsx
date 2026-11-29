import { useRef, type KeyboardEvent, type ReactNode } from 'react'

export interface Chip { id: string; label: string }

/**
 * A single-choice row of tappable chips. Arrow keys move between them; `allowClear` lets a second tap on the chosen chip unselect it.
 * By default the arrow keys also choose the chip they land on (standard radio behaviour). With `selectOnArrow={false}` they only move focus
 * and Enter or Space chooses, for lists where choosing has a side effect such as closing a popover.
 */
export function ChoiceChips({ options, value, onChange, labelledBy, allowClear = false, selectOnArrow = true, children }: {
  options: Chip[]
  value: string
  onChange: (id: string) => void
  labelledBy: string
  allowClear?: boolean
  selectOnArrow?: boolean
  /** Extra controls shown after the chips (outside the radio group), e.g. a "More…" button. */
  children?: ReactNode
}) {
  const group = useRef<HTMLDivElement>(null)
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    if (selectOnArrow) onChange(options[next].id)
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }
  const tabbable = Math.max(0, options.findIndex((option) => option.id === value))
  return (
    <div className="chips">
      <div className="chips-group" role="radiogroup" aria-labelledby={labelledBy} ref={group}>
        {options.map((option, index) => (
          <button
            key={option.id || 'none'}
            type="button"
            role="radio"
            aria-checked={option.id === value}
            tabIndex={index === tabbable ? 0 : -1}
            className={`chip${option.id === value ? ' selected' : ''}`}
            onClick={() => onChange(allowClear && option.id === value ? '' : option.id)}
            onKeyDown={(event) => move(event, index)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  )
}
