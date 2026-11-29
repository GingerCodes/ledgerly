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
// Error tracking: only when a Sentry DSN is configured, and loaded on its own so the pages that do not need it stay small.
if (import.meta.env.VITE_SENTRY_DSN) void import('./lib/monitoring').then(({ initMonitoring }) => initMonitoring())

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
