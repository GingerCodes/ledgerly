import { Routes } from 'react-router'

/**
 * The `<Routes>` component the app renders. When error and performance reporting has started it is Sentry's wrapped version,
 * which names each screen's trace by its route; otherwise it is react-router's own. It is set once, before the first render,
 * so the component never changes while the app is running (a change would remount the whole app).
 */
let tracked: typeof Routes | null = null

export function setTrackedRoutes(component: typeof Routes | null): void {
  tracked = component
}

export function trackedRoutes(): typeof Routes {
  return tracked ?? Routes
}
