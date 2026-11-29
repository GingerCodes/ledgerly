/**
 * The way the rest of the app reports an error it has caught and handled. It does nothing until error reporting has
 * started (see monitoring.ts), and it never imports the reporting library itself, so the library stays out of the pages
 * that do not need it.
 */
type Reporter = (error: unknown, componentStack?: string) => void

let reporter: Reporter | null = null

export function setErrorReporter(next: Reporter | null): void {
  reporter = next
}

export function reportError(error: unknown, componentStack?: string): void {
  reporter?.(error, componentStack)
}
