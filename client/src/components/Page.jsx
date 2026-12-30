import { Plus } from 'lucide-react'
import { useEffect } from 'react'
import { brand } from '../config/brand.js'
import { useEntry } from '../features/transactions/EntryProvider.jsx'
import { Button } from './Button.jsx'
import { MonthSwitcher, PrivacyToggle } from './PageParts.jsx'

export * from './PageParts.jsx'
// The phone app replaces this file. Its top bar also shows line, one short fact about the page, and marks it when alert is set.
export function Page({ title, titleAction, intro, month, actions, children }) {
  const openEntry = useEntry()
  useEffect(() => { document.title = `${title} · ${brand.name}` }, [title])
  return (
    <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1280px] px-4 pt-3 pb-32 outline-none md:px-6 md:pt-6 md:pb-16 xl:px-8">
      <header className="mb-6 flex flex-wrap items-center gap-x-1 gap-y-2 sm:gap-x-3 md:mb-8">
        <div className="mr-auto flex min-w-0 items-center gap-4"><h1 className="min-w-0 text-[22px] leading-tight font-bold tracking-tight md:text-2xl">{title}</h1>{titleAction}</div>
        {month && <div className="order-last w-full sm:order-none sm:w-auto"><MonthSwitcher {...month} /></div>}
        {actions}
        <PrivacyToggle />
        <Button icon={Plus} className="max-md:hidden" aria-label="Add transaction" onClick={() => openEntry()}>Add<span className="max-lg:hidden">transaction</span></Button>
      </header>
      {intro && <div className="mb-5">{intro}</div>}
      {children}
    </main>
  )
}
