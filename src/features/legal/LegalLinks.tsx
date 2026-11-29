import { Link } from 'react-router'

/** Privacy, Terms and Support links for the bottom of the public pages and the app. */
export function LegalLinks({ className = 'legal-links' }: { className?: string }) {
  return (
    <nav className={className} aria-label="Legal and help">
      <Link to="/privacy">Privacy</Link>
      <Link to="/terms">Terms</Link>
      <Link to="/support">Support</Link>
    </nav>
  )
}
