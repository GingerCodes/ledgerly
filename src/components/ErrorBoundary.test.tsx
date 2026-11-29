// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isChunkLoadError } from '../lib/chunk-error'
import * as reporting from '../lib/report-error'
import { ErrorBoundary } from './ErrorBoundary'

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

let failing = true
function Bomb({ message = 'boom' }: { message?: string }) {
  if (failing) throw new Error(message)
  return <p>All good</p>
}

describe('ErrorBoundary', () => {
  it('shows a message instead of a blank screen, and "Try again" retries the children', () => {
    failing = true
    render(<ErrorBoundary inline><Bomb /></ErrorBoundary>)
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong')
    failing = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('All good')).toBeTruthy()
  })

  it('clears the error when the reset key changes, so moving to another screen works again', () => {
    failing = true
    const { rerender } = render(<ErrorBoundary resetKey="/reports"><Bomb /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeTruthy()
    failing = false
    rerender(<ErrorBoundary resetKey="/overview"><Bomb /></ErrorBoundary>)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('All good')).toBeTruthy()
  })

  it('offers a reload (not a retry) when a screen file could not be downloaded after an update', () => {
    failing = true
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    render(<ErrorBoundary><Bomb message="Failed to fetch dynamically imported module: /assets/Reports-abc.js" /></ErrorBoundary>)
    expect(screen.getByRole('alert').textContent).toContain('A new version is available')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reload app' }))
    expect(reload).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe('ErrorBoundary reporting', () => {
  it('reports the error and where in the component tree it happened', () => {
    failing = true
    const report = vi.spyOn(reporting, 'reportError').mockImplementation(() => undefined)
    render(<ErrorBoundary><Bomb message="render failed" /></ErrorBoundary>)
    expect(report).toHaveBeenCalledTimes(1)
    expect((report.mock.calls[0][0] as Error).message).toBe('render failed')
    expect(report.mock.calls[0][1]).toContain('Bomb')
  })
})

describe('isChunkLoadError', () => {
  it('recognises the browser messages for a missing chunk and nothing else', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: x'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
    expect(isChunkLoadError('nope')).toBe(false)
  })
})
