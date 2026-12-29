import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { MonthSwitcher, PrivacyToggle } from '@app/components/PageParts.jsx'

export * from '@app/components/PageParts.jsx'

const ROOTS = ['/overview', '/transactions', '/bills', '/more']
// The iOS frame: a large title that shrinks into the bar, with swipe back on inner pages.
export function Page({ title, titleAction, intro, month, actions, children }) {
  const { pathname } = useLocation()
  const [own] = useState(pathname) // Ionic keeps earlier pages alive while the address moves on
  return (
    <IonPage>
      <IonHeader translucent={false}>
        <IonToolbar>
          {!ROOTS.includes(own) && <IonButtons slot="start"><IonBackButton text="Back" defaultHref={own.startsWith('/accounts/') ? '/accounts' : '/more'} /></IonButtons>}
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end"><PrivacyToggle /></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {!intro && <IonHeader collapse="condense"><IonToolbar><IonTitle size="large">{title}</IonTitle>{titleAction && <div slot="end" className="mt-3 pr-3">{titleAction}</div>}</IonToolbar></IonHeader>}
        <main className="mx-auto w-full max-w-[1100px] px-4 pt-3 pb-10 md:px-6">
          {intro}
          {(month || actions) && <div className="mb-6 flex flex-wrap items-center gap-2">{month && <div className="min-w-56 flex-1"><MonthSwitcher {...month} /></div>}{actions}</div>}
          {children}
        </main>
      </IonContent>
    </IonPage>
  )
}
