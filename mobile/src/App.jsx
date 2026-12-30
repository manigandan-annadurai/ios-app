import { App as Device } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarType } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { IonApp, IonBadge, IonContent, IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react'
import { IonReactRouter } from '@ionic/react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, Route, useLocation } from 'react-router'
import { BrandMark } from '@app/components/BrandMark.jsx'
import { Page } from '@app/components/Page.jsx'
import { LoadError, LoadingRows } from '@app/components/Status.jsx'
import { ToastProvider } from '@app/components/Toast.jsx'
import { AccountPage } from '@app/features/accounts/AccountPage.jsx'
import { AccountsPage } from '@app/features/accounts/AccountsPage.jsx'
import { BillsPage } from '@app/features/bills/BillsPage.jsx'
import { BudgetsPage } from '@app/features/budgets/BudgetsPage.jsx'
import { GoalsPage } from '@app/features/goals/GoalsPage.jsx'
import { usePartOfDay } from '@app/features/greeting/Greeting.jsx'
import { OnboardingPage } from '@app/features/onboarding/OnboardingPage.jsx'
import { OverviewPage } from '@app/features/overview/OverviewPage.jsx'
import { OwedPage } from '@app/features/owed/OwedPage.jsx'
import { ReportsPage } from '@app/features/reports/ReportsPage.jsx'
import { SettingsPage } from '@app/features/settings/SettingsPage.jsx'
import { SummaryPage } from '@app/features/summary/SummaryPage.jsx'
import { EntryProvider, useEntry } from '@app/features/transactions/EntryProvider.jsx'
import { TransactionsPage } from '@app/features/transactions/TransactionsPage.jsx'
import { hasName } from '@app/lib/person.js'
import { useApi } from '@app/lib/queries.js'
import { useSession } from '@app/lib/session.jsx'
import { Ledgerly } from './device/bridge.js'
import { isAndroid } from './device/phone.js'
import { hideSplash } from './device/splash.js'
import { LeaveOnBack, TabsBack } from './device/useBackButton.js'
import { DeviceSync, isPaying } from './device/useDevice.js'
import { readEntryLink } from './entryLink.js'
import { PAGE_ICONS } from './icons.js'
import { PayProvider } from './pay/PayProvider.jsx'
import { Welcome } from './welcome/Welcome.jsx'
import { topColour } from './scenery/skies.js'

// The browser preview has no app links, so it takes one from the address: /?link=ledgerly://add
const previewLink = Capacitor.isNativePlatform() ? null : new URLSearchParams(location.search).get('link')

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
// iOS holds a link that starts the app until this listens, so it also works before the first screen is ready.
function EntryLinks() {
  const openEntry = useEntry()
  useEffect(() => {
    // After Scan & Pay the app asks about that payment, so a shortcut that runs when Google Pay closes must not add it twice.
    const open = async link => { const preset = readEntryLink(link); if (preset && !await isPaying()) openEntry({ preset, keepOpen: true }) }
    if (previewLink) open(previewLink)
    const listener = Device.addListener('appUrlOpen', e => open(e.url))
    return () => { listener.then(l => l.remove()) }
  }, [openEntry])
  return null
}
function Tabs() {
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
function OnTop() {
  const page = useLocation().pathname.split('/')[1]
  const part = usePartOfDay(useSession().user.timezone)
  useEffect(() => {
    Object.assign(document.documentElement.dataset, { page, part })
    return () => { delete document.documentElement.dataset.page; delete document.documentElement.dataset.part }
  }, [page, part])
  return null
}
const Plain = ({ children }) => <IonPage><IonContent><div className="pt-(--ion-safe-area-top) pb-(--ion-safe-area-bottom)">{children}</div></IonContent></IonPage>
function FirstTime({ opened }) {
  const { user } = useSession()
  const [welcomed, setWelcomed] = useState(hasName(user))
  if (welcomed) return <Plain><OnboardingPage /></Plain>
  return <IonPage><IonContent scrollY={false}><Welcome started={opened} onDone={() => setWelcomed(true)} /></IonContent></IonPage>
}
export function App() {
  const { user, status, error, retry } = useSession()
  const ready = Boolean(user) || status === 'error'
  const [opened, setOpened] = useState(false)
  useEffect(() => { if (ready) requestAnimationFrame(() => hideSplash().then(() => setOpened(true))) }, [ready])
  // Status bar text follows the app's theme, which can differ from the phone's, and the night sky on Overview.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    if (!opened) return // light text stays while the green splash is up
    const update = async () => {
      const { theme, scene, page, part } = document.documentElement.dataset
      const dark = Boolean(scene) || theme === 'dark'
      const darkTop = dark || (page === 'overview' && part === 'night')
      const style = darkTop ? Style.Dark : Style.Light
      if (!isAndroid) return StatusBar.setStyle({ style })
      await SystemBars.setStyle({ style, bar: SystemBarType.StatusBar })
      await SystemBars.setStyle({ style: dark ? Style.Dark : Style.Light, bar: SystemBarType.NavigationBar }) // Capacitor remembers it, and sets the colour behind the bars back each time
      const color = scene ? '#10483d' : getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()
      await Ledgerly.setBars({ dark, darkTop, color, topColor: scene ? color : topColour(page, part, dark) })
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-scene', 'data-page', 'data-part'] })
    return () => observer.disconnect()
  }, [opened])
  return (
    <IonApp>
      <ToastProvider>
        {!user?.onboarded && <LeaveOnBack />}
        {!user ? <Plain><div className="px-6 py-12"><BrandMark /><div className="mt-8">{status === 'error' ? <LoadError error={error} retry={retry} /> : <LoadingRows rows={3} />}</div></div></Plain>
          : !user.onboarded ? <FirstTime opened={opened} />
            : <IonReactRouter><EntryProvider><PayProvider><OnTop /><EntryLinks /><DeviceSync /><TabsBack /><Tabs /></PayProvider></EntryProvider></IonReactRouter>}
      </ToastProvider>
    </IonApp>
  )
}
