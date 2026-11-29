// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { ModalDialog } from './ModalDialog'

afterEach(() => { cleanup(); document.body.style.overflow = '' })

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <main><button onClick={() => setOpen(true)}>Open</button><a href="#x">Behind</a></main>
      {open && <ModalDialog onClose={() => setOpen(false)} labelledBy="t"><h2 id="t">Title</h2><input aria-label="First" /><button>Last</button></ModalDialog>}
    </div>
  )
}
const open = () => { screen.getByRole('button', { name: 'Open' }).focus(); fireEvent.click(screen.getByRole('button', { name: 'Open' })) }

describe('ModalDialog', () => {
  it('makes the page behind inert and stops it scrolling while open, and restores both on close', () => {
    render(<Harness />)
    open()
    expect(screen.getByRole('dialog', { name: 'Title' })).toBeTruthy()
    expect(document.querySelector('main')?.hasAttribute('inert')).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('main')?.hasAttribute('inert')).toBe(false)
    expect(document.body.style.overflow).toBe('')
  })

  it('closes on Escape from anywhere, including after focus has left the dialog, and returns focus to the opener', async () => {
    render(<Harness />)
    open()
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open' })))
  })

  it('does not close when an inner control already handled Escape', () => {
    render(<Harness />)
    open()
    const input = screen.getByLabelText('First')
    input.addEventListener('keydown', (event) => event.preventDefault())
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('keeps Tab inside the dialog, wrapping at both ends', () => {
    render(<Harness />)
    open()
    const first = screen.getByLabelText('First')
    const last = screen.getByRole('button', { name: 'Last' })
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('closes when the backdrop is pressed but not when the dialog itself is', () => {
    render(<Harness />)
    open()
    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement as HTMLElement)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
