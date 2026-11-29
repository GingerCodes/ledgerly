import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, useLocation } from 'react-router'
import { LandingPage } from '../features/landing/LandingPage'
import { PRIVACY, SUPPORT, TERMS } from '../features/legal/content'
import { LegalPage } from '../features/legal/LegalPage'
import { clearAfterLogin, peekAfterLogin, safePath } from '../lib/afterLogin'
import { trackedRoutes } from '../lib/tracked-routes'

function Home({ signedIn, standalone }: { signedIn: boolean; standalone: boolean }) {
  const after = signedIn ? peekAfterLogin() : null
  useEffect(() => { if (after) clearAfterLogin() }, [after])
  if (after) return <Navigate to={after} replace />
  // The installed app never shows the marketing page: it opens straight at sign-in or the dashboard.
  if (standalone) return <Navigate to={signedIn ? '/overview' : '/sign-in'} replace />
  return <LandingPage signedIn={signedIn} />
}

function SignInOnly({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const location = useLocation()
  if (signedIn) return <Navigate to={safePath((location.state as { from?: string } | null)?.from) ?? '/overview'} replace />
  return <>{children}</>
}

function RequireSignIn({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const { pathname, search } = useLocation()
  if (!signedIn) return <Navigate to="/sign-in" replace state={{ from: pathname + search }} />
  return <>{children}</>
}

/**
 * The top-level screens. `/` is the marketing home page in a browser and goes straight to sign-in (or the dashboard)
 * in the installed app; `/sign-in` and `/sign-up` are the account forms; `/privacy`, `/terms` and `/support` are plain pages open to
 * everyone; everything else is the app and needs a session.
 */
export function AppRoutes({ signedIn, standalone, authScreen, privateApp }: {
  signedIn: boolean
  standalone: boolean
  authScreen: (mode: 'sign-in' | 'sign-up') => ReactNode
  privateApp: ReactNode
}) {
  // Fixed before the first render (see tracked-routes.ts), so this is the same component every time.
  const Routes = trackedRoutes()
  /* oxlint-disable react/static-components */
  return (
    <Routes>
      <Route path="/" element={<Home signedIn={signedIn} standalone={standalone} />} />
      <Route path="/sign-in" element={<SignInOnly signedIn={signedIn}>{authScreen('sign-in')}</SignInOnly>} />
      <Route path="/sign-up" element={<SignInOnly signedIn={signedIn}>{authScreen('sign-up')}</SignInOnly>} />
      <Route path="/privacy" element={<LegalPage document={PRIVACY} signedIn={signedIn} />} />
      <Route path="/terms" element={<LegalPage document={TERMS} signedIn={signedIn} />} />
      <Route path="/support" element={<LegalPage document={SUPPORT} signedIn={signedIn} />} />
      <Route path="*" element={<RequireSignIn signedIn={signedIn}>{privateApp}</RequireSignIn>} />
    </Routes>
  )
  /* oxlint-enable react/static-components */
}
