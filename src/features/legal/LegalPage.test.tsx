// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../app/AppRoutes'
import { ISSUES_URL, LEGAL_DOCUMENTS, PRIVACY, SUPPORT, TERMS } from './content'

afterEach(cleanup)

const at = (path: string, signedIn = false) => render(
  <MemoryRouter initialEntries={[path]}>
    <AppRoutes signedIn={signedIn} standalone={false} authScreen={() => <p>auth</p>} privateApp={<p>the app</p>} />
  </MemoryRouter>,
)

describe('privacy, terms and support pages', () => {
  it('are public: they open when signed out, without sending you to sign in', () => {
    for (const [path, title] of [['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Use'], ['/support', 'Support']] as const) {
      at(path)
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy()
      cleanup()
    }
  })

  it('offer a way home, and the right one when signed in', () => {
    at('/terms')
    expect(screen.getByRole('link', { name: /Back to home/ }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'Log in' })).toBeTruthy()
    cleanup()
    at('/terms', true)
    expect(screen.getByRole('link', { name: /Back to the app/ }).getAttribute('href')).toBe('/overview')
    expect(screen.getByRole('link', { name: 'Open dashboard' })).toBeTruthy()
  })

  it('link to each other from the footer', () => {
    at('/privacy')
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
    expect(footer.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe('/support')
  })

  it('support leads to the GitHub issues page in a new tab, with a warning that issues are public', () => {
    at('/support')
    const link = screen.getAllByRole('link', { name: /GitHub/ })[0]
    expect(link.getAttribute('href')).toBe(ISSUES_URL)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(screen.getByText(/Issues are public/)).toBeTruthy()
  })

  it('the privacy page names who handles the data, how to delete it, and that analytics need consent', () => {
    const text = JSON.stringify(PRIVACY)
    for (const needed of ['Supabase', 'Vercel', 'Google', 'Sentry', 'Delete my account', 'Allow', 'never sends your name', 'anonymous error report', 'never contains your name', 'about one in ten', 'no record of what you tap or type']) expect(text).toContain(needed)
  })

  it('the terms say plainly that nothing is promised and that it can change or stop', () => {
    const text = JSON.stringify(TERMS).toLowerCase()
    for (const needed of ['open-source', 'as is', 'no warranty', 'discontinue it entirely', 'is financial, tax, investment or legal advice', 'mit license']) expect(text).toContain(needed)
  })

  it('present Ledgerly as an open-source project under the MIT licence, linking to the licence, and never call it a hobby project', () => {
    for (const document of LEGAL_DOCUMENTS) expect(JSON.stringify(document).toLowerCase(), document.name).toContain('open-source')
    expect(JSON.stringify(LEGAL_DOCUMENTS).toLowerCase()).not.toContain('hobby')
    expect(JSON.stringify(TERMS)).toContain('/blob/main/LICENSE')
  })

  it('never put a personal email address or phone number on a public page', () => {
    expect(JSON.stringify(LEGAL_DOCUMENTS)).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d ()-]{8,}\d/)
    expect(JSON.stringify(SUPPORT)).not.toMatch(/mailto:/)
  })
})
