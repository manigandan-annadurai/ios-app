import { useMutation } from '@tanstack/react-query'
import { ArrowLeftRight, CalendarClock, ChartNoAxesColumn, Ellipsis, HandCoins, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen, PieChart, Plus, Settings, Target, Wallet, WifiOff } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { BrandMark } from '../components/BrandMark.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { LoadingRows } from '../components/Status.jsx'
import { EntryProvider, useEntry } from '../features/transactions/EntryProvider.jsx'
import { api } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'

const NAV = [
  ['/', 'Overview', LayoutDashboard], ['/transactions', 'Transactions', ArrowLeftRight], ['/accounts', 'Accounts', Wallet], ['/budgets', 'Budgets', PieChart],
  ['/bills', 'Bills & debt', CalendarClock], ['/goals', 'Goals', Target], ['/owed', 'Owed to you', HandCoins], ['/reports', 'Reports', ChartNoAxesColumn], ['/settings', 'Settings', Settings]
]
const PRIMARY = ['/', '/transactions', '/bills']

function useLogout() {
  const { enter } = useSession()
  return useMutation({ mutationFn: () => api.post('/auth/logout'), onSuccess: () => enter({ user: null }) })
}
function Rail() {
  const [open, setOpen] = useState(() => (localStorage.getItem('rail') ?? (innerWidth >= 1024 ? 'open' : 'closed')) === 'open')
  const logout = useLogout()
  const toggle = () => { localStorage.setItem('rail', open ? 'closed' : 'open'); setOpen(!open) }
  const row = `flex h-11 w-full items-center gap-3 rounded-card text-[15px] transition-colors ${open ? 'px-3' : 'justify-center'}`
  const Toggle = open ? PanelLeftClose : PanelLeftOpen
  const label = text => <span className={open ? 'truncate' : 'sr-only'}>{text}</span>
  return (
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r px-3 py-5 md:flex ${open ? 'w-56' : 'w-[72px]'}`}>
      <div className={`mb-8 flex h-8 items-center ${open ? 'px-2' : 'justify-center'}`}><BrandMark compact={!open} /></div>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {NAV.map(([to, text, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} title={open ? undefined : text}
            className={({ isActive }) => `${row} shrink-0 ${to === '/settings' ? 'mt-auto' : ''} ${isActive ? 'bg-brand-soft font-bold text-brand' : 'font-medium text-muted hover:bg-sunken hover:text-ink'}`}>
            <Icon className="size-[19px] shrink-0" strokeWidth={1.8} aria-hidden="true" />{label(text)}
          </NavLink>
        ))}
      </nav>
      <button type="button" className={`${row} mt-1 font-medium text-muted hover:bg-sunken hover:text-ink`} title={open ? undefined : 'Sign out'} disabled={logout.isPending} onClick={() => logout.mutate()}>
        <LogOut className="size-[19px] shrink-0" strokeWidth={1.8} aria-hidden="true" />{label('Sign out')}
      </button>
      <button type="button" className={`${row} font-medium text-muted hover:bg-sunken hover:text-ink`} aria-expanded={open} title={open ? undefined : 'Expand menu'} onClick={toggle}>
        <Toggle className="size-[19px] shrink-0" strokeWidth={1.8} aria-hidden="true" />{label(open ? 'Collapse' : 'Expand menu')}
      </button>
    </aside>
  )
}
function BottomNav() {
  const [more, setMore] = useState(false)
  const openEntry = useEntry()
  const logout = useLogout()
  const { pathname } = useLocation()
  const base = `/${pathname.split('/')[1]}`
  const cell = active => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${active ? 'font-bold text-brand' : 'font-medium text-muted'}`
  const tab = to => { const [, text, Icon] = NAV.find(n => n[0] === to); return <NavLink to={to} end={to === '/'} className={({ isActive }) => cell(isActive)}><Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />{to === '/bills' ? 'Bills' : text}</NavLink> }
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {tab('/')}{tab('/transactions')}
        <div className="flex items-center justify-center">
          <button type="button" aria-label="Add transaction" onClick={() => openEntry()} className="grid size-12 place-items-center rounded-card bg-brand text-on-brand active:translate-y-px"><Plus className="size-6" aria-hidden="true" /></button>
        </div>
        {tab('/bills')}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" className={cell(!PRIMARY.includes(base))}><Ellipsis className="size-5" aria-hidden="true" />More</button>
      </nav>
      {more && (
        <Sheet title="More" onClose={() => setMore(false)}>
          <ul className="-my-3 divide-y">
            {NAV.filter(([to]) => !PRIMARY.includes(to)).map(([to, text, Icon]) => (
              <li key={to}><NavLink to={to} onClick={() => setMore(false)} className="flex h-14 items-center gap-4 font-semibold"><Icon className="size-5 text-brand" strokeWidth={1.8} aria-hidden="true" />{text}</NavLink></li>
            ))}
            <li><button type="button" onClick={() => logout.mutate()} className="flex h-14 w-full items-center gap-4 font-semibold"><LogOut className="size-5 text-brand" strokeWidth={1.8} aria-hidden="true" />Sign out</button></li>
          </ul>
        </Sheet>
      )}
    </>
  )
}
function OfflineBar() {
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    addEventListener('online', update); addEventListener('offline', update)
    return () => { removeEventListener('online', update); removeEventListener('offline', update) }
  }, [])
  return <div role="status">{offline && <p className="flex items-center gap-2 bg-warn-soft px-4 py-2.5 text-sm font-semibold text-warn md:px-8"><WifiOff className="size-4 shrink-0" aria-hidden="true" />You are offline. Figures may be out of date and changes cannot be saved.</p>}</div>
}
export function AppShell() {
  const { pathname } = useLocation()
  const first = useRef(true)
  // Moves reading position to the new page for keyboard and screen-reader users.
  useEffect(() => {
    if (first.current) { first.current = false; return }
    scrollTo(0, 0)
    document.getElementById('main')?.focus({ preventScroll: true })
  }, [pathname])
  return (
    <EntryProvider>
      <a href="#main" className="sr-only z-50 rounded-card bg-brand px-4 py-3 font-semibold text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <div className="flex min-h-dvh">
        <Rail />
        <div className="min-w-0 flex-1"><OfflineBar /><Suspense fallback={<div className="px-4 py-8 md:px-8"><LoadingRows /></div>}><Outlet /></Suspense></div>
      </div>
      <BottomNav />
    </EntryProvider>
  )
}
