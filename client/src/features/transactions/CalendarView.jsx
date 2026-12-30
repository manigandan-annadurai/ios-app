import { ArrowDownLeft, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Button } from '../../components/Button.jsx'
import { Money } from '../../components/Money.jsx'
import { MonthSwitcher } from '../../components/Page.jsx'
import { Loaded, LoadingRows } from '../../components/Status.jsx'
import { calendarWeeks, shadeOf } from '../../lib/calendar.js'
import { formatDate, formatDay, formatMonth } from '../../lib/dates.js'
import { shortMoney } from '../../lib/money.js'
import { useApi } from '../../lib/queries.js'
import { useMoney, useToday } from '../../lib/session.jsx'
import { useEntry } from './EntryProvider.jsx'
import { TransactionList } from './TransactionList.jsx'

const SHADES = ['', 'bg-[color-mix(in_srgb,var(--ink)_7%,var(--canvas))]', 'bg-[color-mix(in_srgb,var(--ink)_15%,var(--canvas))]', 'bg-[color-mix(in_srgb,var(--ink)_27%,var(--canvas))]']
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Day({ date }) {
  const query = useApi(`/transactions?from=${date}&to=${date}&limit=100`)
  const openEntry = useEntry()
  return (
    <Loaded query={query} skeleton={<LoadingRows rows={2} />}>{data => data.count === 0 ? (
      <section><h3 className="border-b pt-5 pb-2 font-bold">{formatDay(date)}</h3>
        <p className="mt-3.5 mb-3 text-muted">Nothing recorded on this day.</p>
        <Button look="secondary" icon={Plus} onClick={() => openEntry({ preset: { date } })}>Add for {formatDate(date)}</Button></section>
    ) : <TransactionList items={data.items} after={data.pages > 1} />}</Loaded>
  )
}
// One month of spending, a day in each square. The list of a chosen day is shown underneath.
export function CalendarView({ month }) {
  const query = useApi(`/calendar?month=${month.month}`)
  const today = useToday()
  const { hidden, money } = useMoney()
  const [params, setParams] = useSearchParams()
  const asked = params.get('day')
  const chosen = asked?.startsWith(month.month) && /^\d{4}-\d\d-\d\d$/.test(asked) && asked <= today ? asked : month.live ? today : null
  const choose = day => setParams(old => { const p = new URLSearchParams(old); p.set('day', day); return p }, { replace: true })
  return (
    <div className="max-w-2xl">
      <MonthSwitcher {...month} />
      <Loaded query={query} skeleton={<LoadingRows rows={6} />}>{data => {
        const days = new Map(data.days.map(d => [d.date, d]))
        const shade = shadeOf(data.days.map(d => d.spentPaise))
        return (
          <>
            <p className="mt-3.5 mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 px-0.5"><span className="text-sm text-muted">{month.live ? 'Spent this month' : `Spent in ${formatMonth(month.month)}`}</span><Money paise={data.spentPaise} className="text-lg font-bold" /></p>
            <table className="w-full table-fixed border-separate border-spacing-1 text-center" aria-label="Spending by day">
              <thead><tr>{WEEKDAYS.map(d => <th key={d} scope="col" className="pb-0.5 text-[13px] font-semibold text-muted"><abbr title={d} className="no-underline">{d[0]}</abbr></th>)}</tr></thead>
              <tbody>{calendarWeeks(month.month).map((week, w) => <tr key={w}>{week.map((date, i) => {
                if (!date) return <td key={i} />
                const { spentPaise = 0, inPaise = 0 } = days.get(date) ?? {}
                const on = date === chosen
                const now = date === today
                const said = [formatDay(date), spentPaise > 0 ? `spent ${hidden ? 'a hidden amount' : money(spentPaise)}` : spentPaise < 0 ? 'refunded more than spent' : 'nothing spent', inPaise > 0 && 'money in'].filter(Boolean).join(', ')
                return (
                  <td key={i} className="p-0">
                    <button type="button" disabled={date > today} aria-label={said} aria-pressed={on} aria-current={now ? 'date' : undefined} onClick={() => choose(date)}
                      className={`relative flex h-[50px] w-full flex-col items-center justify-center rounded-[11px] leading-tight transition-colors ${on ? 'bg-brand text-on-brand' : hidden ? '' : SHADES[shade(spentPaise)]} ${now && !on ? 'ring-2 ring-brand ring-inset' : ''} ${date > today ? 'text-muted' : ''}`}>
                      <span className={`text-[15px] ${on || now ? 'font-extrabold' : date > today ? '' : 'font-semibold'}`}>{Number(date.slice(8))}</span>
                      <span className="h-[15px] text-xs font-semibold">{spentPaise !== 0 && (hidden ? '••' : shortMoney(spentPaise).replace('₹', ''))}</span>
                      {inPaise > 0 && <ArrowDownLeft className={`absolute top-0.5 right-0.5 size-3.5 ${on ? '' : 'text-in'}`} strokeWidth={3} aria-hidden="true" />}
                    </button>
                  </td>
                )
              })}</tr>)}</tbody>
            </table>
            <p className="mt-2 flex flex-wrap gap-x-4 px-0.5 text-[13px] text-muted">{!hidden && <span>Stronger shade, more spent</span>}<span className="flex items-center gap-1"><ArrowDownLeft className="size-3.5 text-in" strokeWidth={3} aria-hidden="true" />Money in</span></p>
            <div className="mt-1" data-testid="calendar-day">{chosen ? <Day key={chosen} date={chosen} /> : <p className="mt-4 border-t pt-4 text-muted">Tap a day to see its payments.</p>}</div>
          </>
        )
      }}</Loaded>
    </div>
  )
}
