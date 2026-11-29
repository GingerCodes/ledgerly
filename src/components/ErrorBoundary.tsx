import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isChunkLoadError } from '../lib/chunk-error'
import { reportError } from '../lib/report-error'

interface Props {
  children: ReactNode
  /** When this changes (for example the route), a shown error is cleared and the children are tried again. */
  resetKey?: string
  /** Use the small in-page card instead of the full-screen one. */
  inline?: boolean
}

/** Stops a rendering error from blanking the whole app: shows a message with a way to carry on. */
export class ErrorBoundary extends Component<Props, { error: Error | null; resetKey: string | undefined }> {
  constructor(props: Props) {
    super(props)
    this.state = { error: null, resetKey: props.resetKey }
  }

  // A new reset key (the route changed) clears a shown error so the new screen gets a fresh try.
  static getDerivedStateFromProps(props: Props, state: { error: Error | null; resetKey: string | undefined }) {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Ledgerly hit an unexpected error', error, info.componentStack)
    reportError(error, info.componentStack ?? undefined)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const stale = isChunkLoadError(error)
    return (
      <div className={this.props.inline ? 'error-card' : 'error-screen'} role="alert">
        <h2>{stale ? 'A new version is available' : 'Something went wrong'}</h2>
        <p>{stale ? 'Ledgerly was updated while this page was open. Reload to get the latest version; your data is safe.' : 'This screen hit an unexpected problem. Your data is safe. You can try again, or reload the app.'}</p>
        <div className="error-actions">
          {!stale && <button type="button" className="button button-secondary" onClick={() => this.setState({ error: null })}>Try again</button>}
          <button type="button" className="button button-primary" onClick={() => window.location.reload()}>Reload app</button>
        </div>
      </div>
    )
  }
}
