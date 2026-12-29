import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { BrandMark } from '../components/BrandMark.jsx'
import { LoadError, LoadingRows } from '../components/Status.jsx'
import { AuthPage } from '../features/auth/AuthPage.jsx'
import { useSession } from '../lib/session.jsx'
import { AppShell } from './AppShell.jsx'

const page = (load, name) => lazy(() => load().then(m => ({ default: m[name] })))
const Onboarding = page(() => import('../features/onboarding/OnboardingPage.jsx'), 'OnboardingPage')
const Overview = page(() => import('../features/overview/OverviewPage.jsx'), 'OverviewPage')
const Transactions = page(() => import('../features/transactions/TransactionsPage.jsx'), 'TransactionsPage')
const Accounts = page(() => import('../features/accounts/AccountsPage.jsx'), 'AccountsPage')
const AccountDetail = page(() => import('../features/accounts/AccountPage.jsx'), 'AccountPage')
const Budgets = page(() => import('../features/budgets/BudgetsPage.jsx'), 'BudgetsPage')
const Bills = page(() => import('../features/bills/BillsPage.jsx'), 'BillsPage')
const Goals = page(() => import('../features/goals/GoalsPage.jsx'), 'GoalsPage')
const Owed = page(() => import('../features/owed/OwedPage.jsx'), 'OwedPage')
const Reports = page(() => import('../features/reports/ReportsPage.jsx'), 'ReportsPage')
const Summary = page(() => import('../features/summary/SummaryPage.jsx'), 'SummaryPage')
const Settings = page(() => import('../features/settings/SettingsPage.jsx'), 'SettingsPage')

const Splash = ({ children }) => <main className="mx-auto max-w-md px-6 py-16"><BrandMark /><div className="mt-10">{children}</div></main>

function Gate({ allow }) {
  const { user, status, error, retry } = useSession()
  const location = useLocation()
  if (status === 'pending') return <Splash><LoadingRows rows={3} /></Splash>
  if (status === 'error') return <Splash><LoadError error={error} retry={retry} /></Splash>
  const state = !user ? 'guest' : user.onboarded ? 'member' : 'new'
  if (state === allow) return <Suspense fallback={<Splash><LoadingRows rows={3} /></Splash>}><Outlet /></Suspense>
  const from = location.state?.from
  if (state === 'guest') return <Navigate to="/login" replace state={allow === 'member' ? { from: location.pathname + location.search } : undefined} />
  return <Navigate to={state === 'new' ? '/welcome' : from ?? '/'} replace state={state === 'new' ? { from } : undefined} />
}

export function App() {
  return (
    <Routes>
      <Route element={<Gate allow="guest" />}>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<Gate allow="new" />}><Route path="/welcome" element={<Onboarding />} /></Route>
      <Route element={<Gate allow="member" />}>
        <Route element={<AppShell />}>
          <Route index element={<Overview />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="accounts/:id" element={<AccountDetail />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="bills" element={<Bills />} />
          <Route path="goals" element={<Goals />} />
          <Route path="owed" element={<Owed />} />
          <Route path="reports" element={<Reports />} />
          <Route path="summary" element={<Summary />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
