import { Fragment, useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '../../components/Logo'
import { trackPageView } from '../../lib/analytics'
import { appVersion } from '../../lib/version'
import '../../landing.css'
import { ISSUES_URL, UPDATED, type LegalDocument } from './content'
import { LegalLinks } from './LegalLinks'

/** Turns [text](address) into a link: addresses starting with / stay inside the app, others open in a new tab. */
function inline(text: string): ReactNode {
  return text.split(/(\[[^\]]+\]\([^)]+\))/g).map((part, index) => {
    const match = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (!match) return <Fragment key={index}>{part}</Fragment>
    const [, label, href] = match
    return href.startsWith('/')
      ? <Link key={index} to={href}>{label}</Link>
      : <a key={index} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
  })
}

/** Privacy, Terms or Support: plain pages that work signed in or out, in the visitor's own theme. */
export function LegalPage({ document: page, signedIn }: { document: LegalDocument; signedIn: boolean }) {
  useEffect(() => {
    const previous = window.document.title
    window.document.title = `${page.title} · Ledgerly`
    trackPageView(page.path, page.name)
    window.scrollTo(0, 0)
    return () => { window.document.title = previous }
  }, [page])

  return (
    <div className="landing legal-page">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="landing-header scrolled">
        <div className="landing-wrap landing-header-row">
          <Link className="landing-brand" to="/" aria-label="Ledgerly home"><span className="brand-mark"><Logo /></span>Ledgerly</Link>
          <div className="landing-actions">
            {signedIn
              ? <Link className="button button-primary" to="/overview">Open dashboard</Link>
              : <Link className="landing-login" to="/sign-in">Log in</Link>}
          </div>
        </div>
      </header>

      <main id="main" className="legal-main">
        <article className="landing-wrap legal-article">
          <Link className="legal-back" to={signedIn ? '/overview' : '/'}><ArrowLeft size={16} aria-hidden="true" /> {signedIn ? 'Back to the app' : 'Back to home'}</Link>
          <h1>{page.title}</h1>
          {page.dated && <p className="legal-updated">Last updated {UPDATED}</p>}
          <p className="legal-summary">{page.summary}</p>
          {page.blocks.map((block, index) => (
            <section key={block.heading}>
              <h2>{block.heading}</h2>
              {block.paragraphs?.map((text) => <p key={text}>{inline(text)}</p>)}
              {block.list && <ul>{block.list.map((item) => <li key={item}>{inline(item)}</li>)}</ul>}
              {block.qa && <div className="faq-list">{block.qa.map((item) => <details key={item.q} className="faq-item"><summary>{item.q}</summary><p>{inline(item.a)}</p></details>)}</div>}
              {page.path === '/support' && index === 0 && <p><a className="button button-primary" href={ISSUES_URL} target="_blank" rel="noopener noreferrer">Open an issue on GitHub</a></p>}
            </section>
          ))}
          {page.path === '/support' && <p className="legal-updated">Ledgerly version {appVersion}</p>}
        </article>
      </main>

      <footer className="landing-footer">
        <div className="landing-wrap landing-footer-row">
          <span className="landing-brand"><span className="brand-mark"><Logo /></span>Ledgerly</span>
          <LegalLinks />
        </div>
      </footer>
    </div>
  )
}
