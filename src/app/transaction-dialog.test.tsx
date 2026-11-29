// @vitest-environment jsdom
import { createRequire } from 'node:module'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FinanceDatabase } from '../data/finance-database'
import { fakeSupabase } from '../test-support/fake-supabase'
import { AppShell } from './AppShell'
import { FinanceProvider } from './FinanceProvider'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

beforeEach(() => { Element.prototype.scrollIntoView = () => undefined })
afterEach(() => { cleanup(); document.body.style.overflow = '' })

const row = { id: 't1', date: '2026-03-05', type: 'expense', account_id: 'CASH', from_account_id: null, to_account_id: null, description: 'Groceries', amount_paise: 25000, category_id: null, notes: '', created_at: '2026-03-05T00:00:00Z', updated_at: '2026-03-05T00:00:00Z' }

async function shellAt(path: string) {
  const database = await FinanceDatabase.open(fakeSupabase({ transactions: [row] }), `dialog-${path}`)
  render(
    <MemoryRouter initialEntries={[path]}>
      <FinanceProvider database={database}>
        <AppShell userName="Alex" fullName="Alex" email="a@example.com" onSignOut={async () => null} onUpdateName={async () => null} yearView="calendar" onUpdateYearView={async () => null} />
      </FinanceProvider>
    </MemoryRouter>,
  )
  return database
}

describe('the add and edit transaction dialog', () => {
  it('opens on any page from the top-bar button, hides the page behind it, and Escape closes it and returns focus', async () => {
    const database = await shellAt('/reports')
    const add = screen.getAllByRole('button', { name: /Add transaction/ })[0]
    add.focus()
    fireEvent.click(add)
    expect(await screen.findByRole('dialog', { name: 'Add transaction' })).toBeTruthy()
    expect(document.querySelector('main')?.closest('[inert]')).not.toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('main')?.closest('[inert]')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(add))
    await database.close()
  })

  it('closes when the backdrop is pressed', async () => {
    const database = await shellAt('/reports')
    fireEvent.click(screen.getAllByRole('button', { name: /Add transaction/ })[0])
    const dialog = await screen.findByRole('dialog')
    fireEvent.mouseDown(dialog.parentElement as HTMLElement)
    expect(screen.queryByRole('dialog')).toBeNull()
    await database.close()
  })

  it('starts a fresh form, not the edited one, when Add is chosen while editing', async () => {
    const database = await shellAt('/transactions')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Groceries' }))
    const editing = await screen.findByRole('dialog', { name: 'Edit transaction' })
    expect((screen.getByLabelText('Amount (INR)') as HTMLInputElement).value).toBe('250.00')
    expect(editing).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /Add transaction/ })[0])
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Add transaction' })).toBeTruthy())
    expect((screen.getByLabelText('Amount (INR)') as HTMLInputElement).value).toBe('')
    await database.close()
  })
})
