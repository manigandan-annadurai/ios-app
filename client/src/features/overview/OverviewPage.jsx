import { keepPreviousData } from '@tanstack/react-query'
import { ArrowDown, ArrowRight, ArrowUp, CalendarCheck, CircleAlert, CircleCheck, Minus, ReceiptText, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '../../components/Button.jsx'
import { Glyph } from '../../components/Glyph.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, Section, useMonth } from '../../components/Page.jsx'
import { Badge, Empty, Loaded, Skeleton } from '../../components/Status.jsx'
import { toQuery } from '../../lib/api.js'
import { dueText, formatDate, formatMonth, monthRange, shiftMonth } from '../../lib/dates.js'
import { groupLate, owed } from '../../lib/overdue.js'
import { useApi, useNames } from '../../lib/queries.js'
import { useMoney } from '../../lib/session.jsx'
import { categoryColour } from '../../lib/tones.js'
import { Greeting } from '../greeting/Greeting.jsx'
import { useEntry } from '../transactions/EntryProvider.jsx'
import { TransactionList } from '../transactions/TransactionList.jsx'
import { BackupNudge } from './BackupNudge.jsx'
import { CategoryDonut, colourSlices, share } from './CategoryDonut.jsx'
import { MoneyFlow } from './MoneyFlow.jsx'
import { QuickAction } from './QuickAction.jsx'
import { PaydayPanel } from './PaydayPanel.jsx'
import { SpendingChart } from './SpendingChart.jsx'
import { WeekChart } from './WeekChart.jsx'

const more = (to, label) => <Link to={to} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand hover:underline">{label}<ArrowRight className="size-4" aria-hidden="true" /></Link>

function Upcoming({ position }) {
  const names = useNames()
  const late = groupLate(position.obligations)
  const rows = late.flatMap(g => g.items)
  // One late bill has room for its own row. More than one become a single line, so they cannot push each other out of sight.
  const together = rows.length > 1
  const items = position.obligations.filter(o => !together || !o.overdue).slice(0, together ? 3 : 4)
  return (
    <Section title="What needs paying next" aside={more('/bills', 'All bills')}>
      {together && (
        <Link to="/bills" className="mt-3 flex items-center gap-3 rounded-card bg-danger-soft px-3 py-3 text-danger">
          <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="block font-semibold">{rows.length} payments overdue</span><span className="block truncate text-sm">{late.map(g => g.items.length > 1 ? `${g.name} (${g.items.length})` : g.name).join(', ')}</span></span>
          <Money paise={owed(rows)} className="font-bold" /><ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      )}
      {items.length === 0 ? !together && <Empty icon={CircleCheck} title="Nothing is due" action={more('/bills', 'Add a commitment')}>Add rent, subscriptions or an EMI to have them set aside before payday.</Empty> : (
        <ul className="divide-y">{items.map(o => (
          <li key={o.id} className="flex items-center gap-3 py-3">
            <Glyph name={names.category(o.categoryId)?.icon} type={o.kind === 'statement' ? 'repayment' : undefined} colour={o.kind === 'statement' ? 'var(--move)' : categoryColour(o.categoryId, names.categories)} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{o.name}{o.kind === 'statement' && <span className="font-normal text-muted"> statement</span>}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">{formatDate(o.dueDate)}{o.overdue ? <Badge tone="bad" icon={CircleAlert}>{dueText(o.dueDate, position.today)}</Badge> : <span>{dueText(o.dueDate, position.today)}</span>}{o.viaCard && <span>Charged to card</span>}</p>
            </div>
            <div className="text-right"><Money paise={o.remainingPaise} className="font-semibold" />{o.paidPaise > 0 && <p className="text-sm text-muted">left of <Money paise={o.amountPaise} /></p>}</div>
          </li>
        ))}</ul>
      )}
    </Section>
  )
}
export function Change({ now, before, className = '' }) {
  const { money } = useMoney()
  const diff = now - before
  const Icon = diff > 0 ? ArrowUp : diff < 0 ? ArrowDown : Minus
  return <span className={`inline-flex items-center gap-1 text-sm whitespace-nowrap text-muted ${className}`}><Icon className="size-3.5" aria-hidden="true" /><span className="sr-only">{diff > 0 ? 'Up' : diff < 0 ? 'Down' : ''}</span>{diff === 0 ? 'Same' : before <= 0 ? 'New' : money(Math.abs(diff))}</span>
}
function Categories({ data }) {
  const names = useNames()
  const all = colourSlices(data.categories.filter(c => c.currentPaise > 0), names.categories)
  const rows = all.slice(0, 7)
  const total = all.reduce((n, c) => n + c.currentPaise, 0)
  const top = rows[0]?.currentPaise ?? 1
  const { from, to } = monthRange(data.month)
  return (
    <Section title="Where it went" aside={more(`/reports${data.period.live ? '' : `?month=${data.month}`}`, 'Compare')}>
      {rows.length === 0 ? <p className="py-6 text-muted">No spending in {formatMonth(data.month)}.</p> : (
        <div className="items-center gap-x-10 md:max-xl:flex"><CategoryDonut slices={all} /><ol className="min-w-0 flex-1 py-1.5">{rows.map(c => (
          <li key={c.categoryId}>
            <Link to={`/transactions?types=expense,refund&categoryId=${c.categoryId}&from=${from}&to=${to}`} className="row-hover -mx-2 block rounded-card px-2 py-2">
              <span className="flex items-center gap-2.5"><Glyph name={c.icon} colour={c.colour === 'var(--line-strong)' ? 'var(--muted)' : c.colour} className="size-8" /><span className="min-w-0 flex-1 truncate font-semibold">{c.name} <span className="font-normal text-muted">{share(c.currentPaise, total)}</span></span><Change now={c.currentPaise} before={c.previousPaise} /><Money paise={c.currentPaise} className="min-w-[72px] text-right font-semibold" /></span>
              <span className="mt-1.5 block h-1 rounded-full bg-sunken" aria-hidden="true"><span className="grow block h-full rounded-full transition-[width] duration-500" style={{ width: `${c.currentPaise / top * 100}%`, background: c.colour }} /></span>
            </Link>
          </li>
        ))}</ol></div>
      )}
    </Section>
  )
}
export function Insights({ items }) {
  const { sentence } = useMoney()
  if (!items.length) return null
  return <ul className="space-y-2">{items.map(i => { const Icon = i.tone === 'up' ? ArrowUp : i.tone === 'down' ? ArrowDown : Minus; return <li key={i.text} className="flex gap-2.5"><Icon className="mt-1 size-4 shrink-0 text-brand" aria-hidden="true" />{sentence(i.text)}</li> })}</ul>
}
function BudgetAlerts({ data }) {
  const names = useNames()
  if (!data.budgetAlerts.length) return null
  return (
    <ul aria-label="Budget alerts" className="mt-8 divide-y border-y">{data.budgetAlerts.map(b => (
      <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
        <Badge tone={b.status === 'near' ? 'warn' : 'bad'} icon={TriangleAlert}>{b.status === 'near' ? 'Near limit' : b.status === 'reached' ? 'Limit reached' : 'Over budget'}</Badge>
        <span className="order-last w-full sm:order-none sm:w-auto"><strong>{names.category(b.categoryId)?.name}</strong>: <Money paise={b.spentPaise} /> of <Money paise={b.limitPaise} /></span>
        <span className="ml-auto">{more(`/budgets?month=${data.month}`, 'Review')}</span>
      </li>
    ))}</ul>
  )
}
function Week({ data }) {
  const { sentence } = useMoney()
  if (!data.period.live || !data.hasTransactions) return null
  return (
    <Section title="Your week" className="mt-8">
      <dl className="grid gap-x-10 gap-y-3 pt-4 md:grid-cols-2">{[['This week so far', data.week.current], ['Last week', data.week.last]].map(([label, w]) => (
        <div key={label}><dt className="text-sm font-semibold text-muted">{label}, {formatDate(w.from)}{w.to !== w.from && ` to ${formatDate(w.to)}`}</dt><dd className="mt-0.5">{sentence(w.text)}</dd></div>
      ))}</dl>
      <WeekChart days={data.week.days} />
    </Section>
  )
}
// In the first week of a month, points to the month that just ended.
function MonthReady({ data }) {
  if (!data.period.live || !data.hasTransactions || data.period.days > 7) return null
  return <Link to="/summary" className="flex min-h-12 items-center gap-3 rounded-card border bg-surface px-4 py-2.5 text-sm font-semibold"><CalendarCheck className="size-5 text-brand" aria-hidden="true" /><span className="flex-1">Your {formatMonth(shiftMonth(data.month, -1)).split(' ')[0]} summary is ready</span><ArrowRight className="size-4 text-brand" aria-hidden="true" /></Link>
}
export function OverviewPage() {
  const month = useMonth()
  const openEntry = useEntry()
  const query = useApi(`/overview${toQuery({ month: month.live ? '' : month.month })}`, { placeholderData: keepPreviousData })
  const skeleton = <div role="status" aria-label="Loading" className="grid gap-8 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /><Skeleton className="h-80 lg:col-span-2" /></div>
  return (
    <Page title="Overview" intro={<Greeting action={<QuickAction />} />} month={month}>
      <Loaded query={query} skeleton={skeleton}>{data => (
        <div className={`stagger transition-opacity duration-200 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"><div className="min-w-0 space-y-3"><PaydayPanel position={data.position} live={data.period.live} /><MonthReady data={data} /><BackupNudge /></div><Upcoming position={data.position} /></div>
          <MoneyFlow month={data.month} live={data.period.live} totals={data.monthTotals} />
          <BudgetAlerts data={data} />
          {data.owedPaise > 0 && <p className="mt-8 flex flex-wrap items-center justify-between gap-x-4 border-y py-2.5"><span>People owe you <Money paise={data.owedPaise} className="font-semibold" /></span>{more('/owed', 'See who')}</p>}
          <Week data={data} />
          {!data.hasTransactions ? (
            <div className="mt-8 border-t"><Empty icon={ReceiptText} title="Log your first transaction" action={<Button onClick={() => openEntry()}>Add transaction</Button>}>Your spending line, categories and recent activity build up from here.</Empty></div>
          ) : <>
            <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Section title="Net spending so far" className="min-w-0"><SpendingChart data={data} /><div className="mt-5"><Insights items={data.insights} /></div></Section>
              <Categories data={data} />
            </div>
            <Section className="mt-10" title={data.period.live ? 'Recent activity' : `Activity in ${formatMonth(data.month)}`} aside={more(`/transactions${toQuery(monthRange(data.month))}`, 'All transactions')}>
              {data.recent.length ? <TransactionList items={data.recent} after={data.recent.length === 8} /> : <p className="py-6 text-muted">Nothing was logged in {formatMonth(data.month)}.</p>}
            </Section>
          </>}
        </div>
      )}</Loaded>
    </Page>
  )
}
