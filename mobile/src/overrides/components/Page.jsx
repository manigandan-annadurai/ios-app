import { IonBackButton, IonContent, IonHeader, IonPage } from '@ionic/react'
import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { Button } from '@app/components/Button.jsx'
import { MonthSwitcher, PrivacyToggle } from '@app/components/PageParts.jsx'
import { formatMonth } from '@app/lib/dates.js'
import { usePartOfDay } from '@app/features/greeting/Greeting.jsx'
import { useSession } from '@app/lib/session.jsx'
import { PAGE_ICONS } from '../../icons.js'
import { OverviewScene, PageArt } from '../../scenery/Scenery.jsx'

export * from '@app/components/PageParts.jsx'
// The button in the bar shows one short word. It is 36px high and can be pressed 4px above and below.
export const PageAction = ({ short, children, ...rest }) => <Button {...rest} size="sm" className="relative after:absolute after:inset-x-0 after:-inset-y-1" aria-label={short && children}>{short ?? children}</Button>

const ROOTS = ['overview', 'transactions', 'bills', 'more']
// The phone frame. The bar stays in place and holds the page's icon, name, one useful line and its button.
// Overview shows the greeting there instead (intro), over a scene for the time of day. Inner pages also get the native back button and swipe.
export function Page({ title, titleAction, intro, line, alert, month, actions, children }) {
  const { pathname } = useLocation()
  const [[, section, inner]] = useState(() => pathname.split('/')) // Ionic keeps earlier pages alive while the address moves on
  const root = ROOTS.includes(section)
  const Icon = PAGE_ICONS[section]
  const part = usePartOfDay(useSession().user.timezone)
  return (
    <IonPage>
      <IonHeader translucent={false} className={`bar ${intro ? '' : 'border-b'}`} data-sky={intro ? part : undefined}>
        <div className={`mx-auto flex h-16 w-full max-w-[1100px] items-center gap-2.5 pr-1 md:pr-3 ${root ? 'pl-4 md:pl-6' : 'pl-1 md:pl-3'}`}>
          {!root && <IonBackButton text="" aria-label="Back" className="-mr-2.5" defaultHref={inner ? '/accounts' : '/more'} />}
          {intro ? <><h1 className="sr-only">{title}</h1><div className="min-w-0 flex-1">{intro}</div></> : <>
            <span className="grid size-10 shrink-0 place-items-center rounded-card bg-brand-soft text-brand" aria-hidden="true"><Icon className="size-[21px]" strokeWidth={1.9} /></span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[19px] leading-6 font-bold tracking-tight">{title}</h1>
              <p data-testid="bar-line" className={`flex min-h-[18px] items-center gap-1 text-[13px] leading-[18px] ${alert ? 'font-semibold text-danger' : 'text-muted'}`}>{alert && <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />}<span className="truncate">{line ?? (month && formatMonth(month.month))}</span></p>
            </div>
            {titleAction}{actions}
          </>}
          <PrivacyToggle />
        </div>
      </IonHeader>
      <IonContent fixedSlotPlacement="before">
        {intro ? <OverviewScene /> : <PageArt page={section} />}
        <div className={intro ? 'over-scene' : undefined}><main className="mx-auto w-full max-w-[1100px] px-4 pt-4 pb-10 md:px-6">
          {month && <div className="mb-5"><MonthSwitcher {...month} /></div>}
          {children}
        </main></div>
      </IonContent>
    </IonPage>
  )
}
