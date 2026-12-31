import { IonBadge, IonContent, IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react'
import { ChevronRight, Plus } from 'lucide-react'
import { useEffect } from 'react'
import { Link, Navigate, Route, useLocation } from 'react-router'
import { Page } from '@app/components/Page.jsx'
import { AccountPage } from '@app/features/accounts/AccountPage.jsx'
import { AccountsPage } from '@app/features/accounts/AccountsPage.jsx'
import { BillsPage } from '@app/features/bills/BillsPage.jsx'
import { BudgetsPage } from '@app/features/budgets/BudgetsPage.jsx'
import { GoalsPage } from '@app/features/goals/GoalsPage.jsx'
import { usePartOfDay } from '@app/features/greeting/Greeting.jsx'
import { OverviewPage } from '@app/features/overview/OverviewPage.jsx'
import { OwedPage } from '@app/features/owed/OwedPage.jsx'
import { ReportsPage } from '@app/features/reports/ReportsPage.jsx'
import { SettingsPage } from '@app/features/settings/SettingsPage.jsx'
import { SummaryPage } from '@app/features/summary/SummaryPage.jsx'
import { TransactionsPage } from '@app/features/transactions/TransactionsPage.jsx'
import { useApi } from '@app/lib/queries.js'
import { useSession } from '@app/lib/session.jsx'
import { useEntry } from '@app/features/transactions/EntryProvider.jsx'
import { PAGE_ICONS } from './icons.js'

const MORE = [['accounts', 'Accounts'], ['budgets', 'Budgets'], ['goals', 'Goals'], ['owed', 'Owed to you'], ['reports', 'Reports'], ['summary', 'Monthly summary'], ['settings', 'Settings']]
const MorePage = () => (
  <Page title="More" line="Accounts, budgets, goals and settings">
    <ul className="stagger divide-y border-y">{MORE.map(([name, text]) => {
      const Icon = PAGE_ICONS[name]
      return <li key={name}><Link to={`/${name}`} className="flex h-14 items-center gap-4 font-semibold"><Icon className="size-5 text-brand" strokeWidth={1.8} aria-hidden="true" /><span className="flex-1">{text}</span><ChevronRight className="size-4 text-muted" aria-hidden="true" /></Link></li>
    })}</ul>
  </Page>
)
const tab = (name, label, late = 0) => {
  const Icon = PAGE_ICONS[name]
  return <IonTabButton tab={name} href={`/${name}`}><Icon className="size-[22px]" strokeWidth={1.8} aria-hidden="true" /><IonLabel>{label}</IonLabel>{late > 0 && <IonBadge className="late-badge">{late}<span className="sr-only"> overdue</span></IonBadge>}</IonTabButton>
}
// Ionic only renders tab buttons in the bar. This one opens the entry sheet, so it never navigates to its href.
function AddButton() {
  const openEntry = useEntry()
  return <button type="button" aria-label="Add transaction" onClick={() => openEntry()} className="mx-2 grid size-11 shrink-0 place-items-center self-center rounded-card bg-brand text-on-brand transition-transform active:scale-90"><Plus className="size-6" aria-hidden="true" /></button>
}
AddButton.isTabButton = true
export function Tabs() {
  const late = useApi('/bills').data?.obligations.filter(o => o.overdue).length
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/bills" element={<BillsPage />} />
        <Route path="/more" element={<MorePage />} />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/accounts/:id" element={<AccountPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/owed" element={<OwedPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/summary" element={<SummaryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom">
        {tab('overview', 'Overview')}
        {tab('transactions', 'Transactions')}
        <AddButton tab="add" href="/add" />
        {tab('bills', 'Bills', late)}
        {tab('more', 'More')}
      </IonTabBar>
    </IonTabs>
  )
}
// Tells the status bar which page is on top, and at what time of day.
export function OnTop() {
  const page = useLocation().pathname.split('/')[1]
  const part = usePartOfDay(useSession().user.timezone)
  useEffect(() => {
    Object.assign(document.documentElement.dataset, { page, part })
    return () => { delete document.documentElement.dataset.page; delete document.documentElement.dataset.part }
  }, [page, part])
  return null
}
export const Plain = ({ children }) => <IonPage><IonContent><div className="pt-(--ion-safe-area-top) pb-(--ion-safe-area-bottom)">{children}</div></IonContent></IonPage>
