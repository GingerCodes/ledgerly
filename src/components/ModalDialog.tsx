import { useEffect, useRef, useState, type ReactNode } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * A modal dialog: the page behind is inert (no clicks, no Tab, hidden from screen readers) and does not scroll, Tab stays inside the dialog,
 * Escape and a click on the backdrop close it, and focus goes back to where it came from. Render it as a sibling of the content it covers.
 */
export function ModalDialog({ onClose, labelledBy, className = '', contentClassName = '', children }: {
  onClose: () => void
  labelledBy: string
  className?: string
  contentClassName?: string
  children: ReactNode
}) {
  const backdrop = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  // Read while rendering: by the time effects run, the dialog's own autofocus has already moved focus inside it.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null))
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useEffect(() => {
    const behind = [...(backdrop.current?.parentElement?.children ?? [])].filter((element): element is HTMLElement => element !== backdrop.current && element instanceof HTMLElement)
    const wasInert = behind.map((element) => element.hasAttribute('inert'))
    behind.forEach((element) => element.setAttribute('inert', ''))
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (!content.current?.contains(document.activeElement)) content.current?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close.current(); return }
      if (event.key !== 'Tab' || !content.current) return
      const items = [...content.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.tabIndex >= 0)
      if (!items.length) { event.preventDefault(); return }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !content.current.contains(active))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (active === last || !content.current.contains(active))) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    const shown = backdrop.current
    return () => {
      document.removeEventListener('keydown', onKey)
      behind.forEach((element, index) => element.toggleAttribute('inert', wasInert[index]))
      document.body.style.overflow = scroll
      // Only when the dialog is really gone: React's development double-run of effects removes and re-adds it within the same task.
      queueMicrotask(() => { if (opener?.isConnected && !shown?.isConnected) opener.focus() })
    }
  }, [opener])

  return (
    <div className={`modal-backdrop ${className}`} ref={backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className={`modal-content ${contentClassName}`} ref={content} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1}>{children}</div>
    </div>
  )
}
