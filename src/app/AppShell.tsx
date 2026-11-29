import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, useLocation, useNavigate } from 'react-router'
import { ChevronRight, LockKeyhole, LogOut, Menu } from 'lucide-react'
import { type Transaction, type TransactionInput } from '../domain/models'
import { AddMenu, type AddKind } from '../components/AddMenu'
import { Logo } from '../components/Logo'
import { LegalLinks } from '../features/legal/LegalLinks'
import { MobileMenu } from '../components/MobileMenu'
import { NoticeBanner } from '../components/Notice'
import { OverviewPage } from '../features/overview/OverviewPage'
import { useExpenseReport } from '../features/reports/useExpenseReport'
import { ModalDialog } from '../components/ModalDialog'
import { TransactionForm } from '../features/transactions/TransactionForm'
import { TransactionsPage } from '../features/transactions/TransactionsPage'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { currentPeriodYear, makePeriod, type PeriodMode } from '../lib/period'
import { trackPageView } from '../lib/analytics'
import { appVersion } from '../lib/version'
import { trackedRoutes } from '../lib/tracked-routes'
import { useFinance, useFinanceQuery } from './finance-context'
import { menuSections, pageTitle, sectionOf, sections, type Section } from './navigation'

// Screens that are not the first thing people see load on demand.
const AccountsPage = lazy(() => import('../features/accounts/AccountsPage').then((module) => ({ default: module.AccountsPage })))
const ReportsPage = lazy(() => import('../features/reports/ReportsPage').then((module) => ({ default: module.ReportsPage })))
const SettingsPage = lazy(() => import('../features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })))

export function AppShell({ userName, fullName, email, onSignOut, onUpdateName, yearView, onUpdateYearView }: {
  /** Name for the top bar (falls back to the email). */
  userName: string
  /** The stored full name, or '' if none. */
  fullName: string
  email: string | undefined
  /** Resolves to the sign-out error, if any. */
  onSignOut: (options?: { local?: boolean }) => Promise<Error | null>
  onUpdateName: (name: string) => Promise<Error | null>
  /** Financial or calendar year, from the user's account preference. */
  yearView: PeriodMode
  onUpdateYearView: (mode: PeriodMode) => Promise<Error | null>
}) {
  const { database, accounts, categories, clearNotice, runAction, showError } = useFinance()
  const { pathname, key: locationKey, state: locationState } = useLocation()
  const startWith = (locationState as { add?: 'account' | 'deposit' } | null)?.add
  const navigate = useNavigate()
  const mode = yearView
  const Routes = trackedRoutes() // the same component for the whole session (see tracked-routes.ts)
  const [year, setYear] = useState(() => currentPeriodYear(mode))
  // Changing the preference moves every year-based view to the current period of the new kind.
  const [shownMode, setShownMode] = useState(mode)
  if (shownMode !== mode) {
    setShownMode(mode)
    setYear(currentPeriodYear(mode))
  }
  const period = makePeriod(mode, year)
  // The transaction form belongs to the screen it was opened on (null = new transaction, else the one being edited),
  // so it disappears when you leave that screen, including with the browser's back button.
  const [openForm, setOpenForm] = useState<{ transaction: Transaction | null; path: string } | null>(null)
  const transactionForm = openForm?.path === pathname ? openForm.transaction : undefined
  /** The Accounts page opens the account or deposit form when navigated to with `state.add`; the key remounts the page on each visit. */
  const addNew = (kind: AddKind) => {
    if (kind === 'transaction') showForm(null)
    else navigate('/accounts', { state: { add: kind } })
  }
  const showForm = (transaction: Transaction | null, path = pathname) => setOpenForm({ transaction, path })
  const closeForm = () => setOpenForm(null)
  const report = useExpenseReport(mode)
  // What the form learns from; only read while the form is open.
  const formOpen = transactionForm !== undefined
  const suggestions = useFinanceQuery((db) => formOpen ? db.getSuggestionTransactions() : [], [formOpen])
  const activeSection = sections.find((item) => item.id === sectionOf(pathname))

  // The phone menu belongs to the screen it was opened on, so the browser's back button closes it too.
  const [menuAt, setMenuAt] = useState<string | null>(null)
  const menuOpen = menuAt === pathname
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeMenu = () => {
    setMenuAt(null)
    menuButtonRef.current?.focus()
  }

  // One page view per real screen; paths that only redirect have no title and are skipped.
  useEffect(() => {
    const title = pageTitle(pathname)
    if (!title) return
    trackPageView(pathname, title)
    document.title = `${title} · Ledgerly`
  }, [pathname])

  async function saveTransaction(value: TransactionInput, reason: string, keepOpen: boolean) {
    await runAction(() => database.saveTransaction(value, reason), value.id ? 'Transaction updated.' : 'Transaction added.')
    if (!keepOpen) closeForm()
  }

  async function signOut() {
    const error = await onSignOut()
    if (error) showError(error)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/overview">
          <span className="brand-mark"><Logo /></span>
          <span><strong>Ledgerly</strong><small>PERSONAL FINANCE</small></span>
        </Link>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="side-nav" aria-label="Main navigation">
          {sections.map(({ id, label, icon: Icon, path, menu }) => (
            <NavLink key={id} to={path} className={({ isActive }) => `nav-item ${isActive ? 'selected' : ''} ${menu ? 'nav-secondary' : ''}`} onClick={() => { closeForm(); clearNotice() }}>
              {({ isActive }) => <><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{isActive && <ChevronRight className="nav-chevron" size={15} />}</>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {/* Hidden by CSS in the installed app and on phones, where Sign out lives in Settings -> Account. */}
          <div className="sidebar-user">
            <span className="sidebar-avatar" aria-hidden="true">{userName.charAt(0).toUpperCase()}</span>
            <span className="sidebar-user-text"><b>{userName}</b>{email && email !== userName && <small>{email}</small>}</span>
            <button type="button" className="button button-secondary sidebar-signout" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button>
          </div>
          <div className="privacy-badge"><LockKeyhole size={16} /><span><b>Private by design</b><small>Protected by your account</small></span></div>
          <p className="sidebar-foot">Cloud-backed · INR only</p>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button ref={menuButtonRef} type="button" className={`menu-button ${activeSection?.menu ? 'active' : ''}`} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuAt(pathname)}><Menu size={22} /></button>
          <div className="mobile-brand"><span className="brand-mark"><Logo /></span> Ledgerly</div>
          <div className="breadcrumb">Finance <ChevronRight size={14} /> <strong>{activeSection?.label}</strong></div>
          <div className="topbar-right">
            <AddMenu onAdd={addNew} />
          </div>
        </header>

        <main className="page-content">
          <NoticeBanner />
          <div className="page-transition" key={activeSection?.id ?? pathname}>
          <ErrorBoundary inline resetKey={pathname}>
          <Suspense fallback={<div className="page-loading" role="status"><span>Loading…</span><div className="loading-bar" aria-hidden="true" /></div>}>
          {/* oxlint-disable-next-line react/static-components */}
          <Routes>
            <Route path="/overview" element={<OverviewPage onNavigate={(section: Section) => navigate(`/${section}`)} onEditTransaction={(transaction) => showForm(transaction)} />} />
            <Route path="/transactions" element={<TransactionsPage period={period} onYearChange={setYear} onOpenForm={showForm} />} />
            <Route path="/reports" element={<ReportsPage report={report} mode={mode} onEditTransaction={(item) => { navigate('/transactions'); showForm(item, '/transactions') }} />} />
            <Route path="/accounts" element={<AccountsPage key={locationKey} startWith={startWith} />} />
            <Route path="/deposits" element={<Navigate to="/accounts" replace />} />
            <Route path="/settings" element={<Navigate to="/settings/categories" replace />} />
            <Route path="/settings/:tab" element={<SettingsPage fullName={fullName} email={email} onSaveName={onUpdateName} yearView={yearView} onSaveYearView={onUpdateYearView} onSignOut={() => void signOut()} onAccountDeleted={() => onSignOut({ local: true })} />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
          </Suspense>
          </ErrorBoundary>
          </div>
        </main>
        <footer className="app-footer"><span>Ledgerly · Personal Finance Tracker · <span title="Release and commit this build was made from">{appVersion}</span></span><LegalLinks className="legal-links footer-legal" /><span><LockKeyhole size={13} /> Stored in your private account</span></footer>
      </div>

      {menuOpen && <MobileMenu items={menuSections} onClose={closeMenu} />}

      {transactionForm !== undefined && (
        <ModalDialog onClose={closeForm} labelledBy="transaction-form-title" className="txn-backdrop" contentClassName="txn-sheet">
          <TransactionForm key={transactionForm?.id ?? 'new-transaction'} transaction={transactionForm} accounts={accounts} categories={categories} transactions={suggestions} onCancel={closeForm} onSave={saveTransaction} />
        </ModalDialog>
      )}
    </div>
  )
}
