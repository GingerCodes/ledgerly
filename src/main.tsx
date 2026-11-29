import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './theme-tokens.css'
import './index.css'
import './theme-aurora.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { AnalyticsConsent } from './components/AnalyticsConsent.tsx'
import { InstallPrompt } from './components/InstallPrompt.tsx'
import { initAnalytics } from './lib/analytics.ts'
import { initTheme } from './lib/theme.ts'
import UpdateBanner from './UpdateBanner.tsx'

initAnalytics()
initTheme()
// Error and performance tracking: only when a Sentry DSN is configured, and loaded as its own chunk. It starts before the first
// render so that the router can be wrapped and the page load is traced; if it cannot load, the app simply starts without it.
if (import.meta.env.VITE_SENTRY_DSN) {
  try {
    ;(await import('./lib/monitoring')).initMonitoring()
  } catch (error) {
    console.warn('Error tracking could not start', error)
  }
}

// A deploy while the page is open can leave it asking for chunk files that no longer exist; reload once to pick up the new version.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    if (sessionStorage.getItem('ledgerly-preload-reload')) return
    sessionStorage.setItem('ledgerly-preload-reload', '1')
  } catch { /* storage unavailable: fall through to the error screen */ return }
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
    <div className="toast-stack">
      <UpdateBanner />
      <AnalyticsConsent />
      <InstallPrompt />
    </div>
  </StrictMode>,
)
