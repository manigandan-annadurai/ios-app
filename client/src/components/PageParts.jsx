import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { formatMonth, monthOf, shiftMonth } from '../lib/dates.js'
import { useSession, useToday } from '../lib/session.jsx'
import { Button, IconButton } from './Button.jsx'

// ahead is how many months past this one can be opened. With -1 only finished months can, and the last one is shown first.
export function useMonth(ahead = 0) {
  const [params, setParams] = useSearchParams()
  const today = monthOf(useToday())
  const latest = shiftMonth(today, ahead)
  const current = ahead < 0 ? latest : today
  const asked = params.get('month')
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked ?? '') && asked <= latest ? asked : current
  const setMonth = next => setParams(old => { const p = new URLSearchParams(old); next === current ? p.delete('month') : p.set('month', next); return p }, { replace: true })
  return { month, setMonth, current, latest, live: month === today }
}
export function MonthSwitcher({ month, setMonth, current, latest }) {
  return (
    <div role="group" aria-label="Month" className="flex items-center rounded-card border border-line-strong/40 bg-surface">
      <IconButton label="Previous month" icon={ChevronLeft} onClick={() => setMonth(shiftMonth(month, -1))} />
      <button type="button" onClick={() => setMonth(current)} title={`Go to ${formatMonth(current)}`} aria-live="polite" className="h-11 min-w-32 flex-1 rounded-card text-sm font-semibold"><span key={month} className="reveal inline-block">{formatMonth(month)}</span></button>
      <IconButton label="Next month" icon={ChevronRight} disabled={month >= latest} onClick={() => setMonth(shiftMonth(month, 1))} />
    </div>
  )
}
// The main button of a page. The phone app has less room and shows the short word instead.
export const PageAction = ({ short, children, ...rest }) => <Button look="secondary" {...rest}>{children}</Button>
export function PrivacyToggle() {
  const { user, setPreference } = useSession()
  const hidden = user.hideAmounts
  return <IconButton data-pop label={hidden ? 'Show amounts' : 'Hide amounts'} icon={hidden ? EyeOff : Eye} onClick={() => setPreference({ hideAmounts: !hidden })} />
}
export function Section({ title, aside, children, className = '' }) {
  return (
    <section className={className}>
      {(title || aside) && <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b pb-2"><h2 className="text-base font-bold tracking-tight">{title}</h2>{aside}</div>}
      {children}
    </section>
  )
}
