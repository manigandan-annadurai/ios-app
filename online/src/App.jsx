import { IonApp } from '@ionic/react'
import { IonReactRouter } from '@ionic/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router'
import { BrandMark } from '@app/components/BrandMark.jsx'
import { LoadError, LoadingRows } from '@app/components/Status.jsx'
import { ToastProvider } from '@app/components/Toast.jsx'
import { brand } from '@app/config/brand.js'
import { OnboardingPage } from '@app/features/onboarding/OnboardingPage.jsx'
import { EntryProvider } from '@app/features/transactions/EntryProvider.jsx'
import { SessionProvider, useSession } from '@app/lib/session.jsx'
import { EntryLinks } from '@mobile/device/EntryLinks.jsx'
import { hideSplash } from '@mobile/device/splash.js'
import { leave, LeaveOnBack, TabsBack, useBackButton } from '@mobile/device/useBackButton.js'
import { useBars } from '@mobile/device/useBars.js'
import { DeviceSync, resetDevice } from '@mobile/device/useDevice.js'
import { PayProvider } from '@mobile/pay/PayProvider.jsx'
import { OnTop, Plain, Tabs } from '@mobile/Tabs.jsx'
import { SignOut } from './account.jsx'
import { AuthPages, NewPassword } from './auth/AuthPages.jsx'
import { connected, openedToReset, supabase } from './auth/supabase.js'
import { keptPerson, native } from './device/native.js'

const NotConnected = () => <main className="mx-auto max-w-[440px] px-6 py-16"><h1 className="text-[26px] font-bold tracking-tight">Not connected yet</h1><p className="mt-2 text-muted">Copy <code>online/.env.example</code> to <code>online/.env.local</code>, fill in the two values from your Supabase project, and start the app again.</p></main>
const newClient = () => new QueryClient({
  defaultOptions: { queries: { staleTime: 20_000, networkMode: 'always', retry: (count, err) => count < 1 && (err.status === 0 || err.status >= 500) && navigator.onLine }, mutations: { networkMode: 'always' } }
})
// The phone's splash opens once there is something to show. A slow server is not waited for longer than this.
const PATIENCE = 5000
let openSplash
const splashOpened = new Promise(done => { openSplash = () => { openSplash = () => {}; hideSplash().then(done) } })
function useSplash(ready) {
  useEffect(() => { if (ready) openSplash() }, [ready])
}
function useOpened() {
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => openSplash(), PATIENCE)
    splashOpened.then(() => { clearTimeout(timer); setOpened(true) })
    return () => clearTimeout(timer)
  }, [])
  return opened
}
// Starting again also forgets that renewing the sign-in failed, which Supabase otherwise remembers for a minute.
const again = () => location.reload()
function Ledger() {
  const { user, status, error, retry } = useSession()
  useEffect(() => { document.title = brand.name }, [])
  useSplash(Boolean(user) || status === 'error')
  const waiting = native && !user && status === 'error'
  useEffect(() => {
    if (!waiting) return
    addEventListener('online', again)
    return () => removeEventListener('online', again)
  }, [waiting])
  if (!user) return <Plain><LeaveOnBack /><div className="mx-auto max-w-md px-6 py-12"><BrandMark /><div className="mt-8">{status === 'error' ? <><LoadError error={error} retry={native ? again : retry} /><div className="mt-4"><SignOut /></div></> : <LoadingRows rows={3} />}</div></div></Plain>
  if (!user.onboarded) return <Plain><LeaveOnBack /><OnboardingPage /></Plain>
  return <IonReactRouter><EntryProvider><PayProvider><OnTop />{native && <><EntryLinks /><DeviceSync /></>}<TabsBack /><Tabs /></PayProvider></EntryProvider></IonReactRouter>
}
// Everything loaded belongs to one person, so the next one to sign in here starts with nothing.
function Person() {
  const [client] = useState(newClient)
  return <QueryClientProvider client={client}><SessionProvider><Ledger /></SessionProvider></QueryClientProvider>
}
// Android's back button: to the page before, and out of the app from the sign-in page.
const back = () => { if (['/', '/login'].includes(location.pathname)) return leave(); history.back(); return true }
function Plainly({ children }) {
  useBackButton(back)
  useSplash(true)
  return <div className="plain-page"><BrowserRouter>{children}</BrowserRouter></div>
}
function Session() {
  const [person, setPerson] = useState() // undefined until the first answer, null when signed out
  const [resetting, setResetting] = useState(openedToReset)
  useEffect(() => {
    // Without internet Supabase finds nobody, although someone is signed in on this phone.
    const kept = last => keptPerson().then(id => setPerson(now => now ?? id ?? last))
    kept()
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) return setPerson(session.user.id)
      if (event !== 'SIGNED_OUT') return kept(null)
      if (native) resetDevice().catch(() => {}) // the lock, reminders and widget belonged to this person
      history.replaceState(null, '', '/') // the next person starts at sign-in, not on this page
      setPerson(null)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (person === undefined) return null
  if (!person) return <Plainly><AuthPages onReset={setResetting} /></Plainly>
  if (resetting) return <Plainly><NewPassword onDone={() => setResetting(false)} /></Plainly>
  return <Person key={person} />
}
const pages = newClient() // for the forms before anyone is signed in
export function App() {
  useSplash(!connected)
  useBars(useOpened())
  return <IonApp><QueryClientProvider client={pages}><ToastProvider>{connected ? <Session /> : <NotConnected />}</ToastProvider></QueryClientProvider></IonApp>
}
