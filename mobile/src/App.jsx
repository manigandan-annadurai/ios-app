import { IonApp, IonContent, IonPage } from '@ionic/react'
import { IonReactRouter } from '@ionic/react-router'
import { useEffect, useState } from 'react'
import { BrandMark } from '@app/components/BrandMark.jsx'
import { LoadError, LoadingRows } from '@app/components/Status.jsx'
import { ToastProvider } from '@app/components/Toast.jsx'
import { OnboardingPage } from '@app/features/onboarding/OnboardingPage.jsx'
import { EntryProvider } from '@app/features/transactions/EntryProvider.jsx'
import { hasName } from '@app/lib/person.js'
import { useSession } from '@app/lib/session.jsx'
import { EntryLinks } from './device/EntryLinks.jsx'
import { hideSplash } from './device/splash.js'
import { LeaveOnBack, TabsBack } from './device/useBackButton.js'
import { useBars } from './device/useBars.js'
import { DeviceSync } from './device/useDevice.js'
import { PayProvider } from './pay/PayProvider.jsx'
import { OnTop, Plain, Tabs } from './Tabs.jsx'
import { Welcome } from './welcome/Welcome.jsx'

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
  useBars(opened)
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
