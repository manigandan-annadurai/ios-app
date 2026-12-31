import { ChevronDown, ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Money } from '../../components/Money.jsx'
import { daysBetween, formatDay } from '../../lib/dates.js'
import { useRolling } from '../../lib/motion.js'
import { formatMoney, toInput } from '../../lib/money.js'
import { useMoney } from '../../lib/session.jsx'
import { GoalForm } from '../goals/GoalsPage.jsx'
import { useEntry } from '../transactions/EntryProvider.jsx'
import { AffordSheet } from './AffordSheet.jsx'
import { InAccounts } from './InAccounts.jsx'

function Line({ label, paise, sign, strong, note }) {
  return (
    <div className={`grid grid-cols-[1fr_auto] gap-x-4 border-t border-white/15 py-2.5 ${strong ? 'font-bold text-mint' : ''}`}>
      <dt>{label}{note && <span className="block text-sm font-normal text-[#bcd3c8]">{note}</span>}</dt>
      <dd>{sign && <span aria-label="minus">− </span>}<Money paise={paise} /></dd>
    </div>
  )
}
// Where the cash held today is already spoken for.
function Allocation({ p }) {
  const bills = p.commitmentsPaise + p.statementsPaise
  if (p.availablePaise < 0 || p.liquidPaise <= 0) return null
  const parts = [['Free', p.availablePaise, 'bg-mint'], ['Bills', bills, 'bg-[#ffb39f]'], ['Goals', p.reservedPaise, 'bg-[#9cc3ff]']].filter(([, v]) => v > 0)
  return (
    <div className="mt-7">
      <div className="grow flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{parts.map(([label, v, tone]) => <span key={label} className={`min-w-1.5 transition-[flex-grow] duration-500 ${tone}`} style={{ flexGrow: v / p.liquidPaise, flexBasis: 0 }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">{parts.map(([label, v, tone]) => <li key={label} className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${tone}`} aria-hidden="true" /><span className="text-[#d5e4dc]">{label}</span> <Money paise={v} className="font-semibold" /></li>)}</ul>
    </div>
  )
}
// What today can take without touching bills, goals or the days after it.
function Today({ p }) {
  const { daily: d, availablePaise } = p
  const over = d.leftPaise < 0
  if (availablePaise < 0 || (d.dayPaise === 0 && d.spentPaise === 0)) return (
    <div data-testid="today">
      <p className="font-semibold">Nothing is safe to spend yet</p>
      <p className="mt-0.5 text-sm text-[#d5e4dc]">{availablePaise < 0 ? <><Money paise={-availablePaise} /> more is needed for {p.reservedPaise > 0 ? 'bills and goals' : 'bills due'} before payday.</> : 'What you have is set aside until payday.'}</p>
    </div>
  )
  return (
    <div data-testid="today">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3"><p className="font-semibold">Safe to spend today</p><p className="text-sm text-[#d5e4dc]"><Money paise={d.dayPaise} /> a day</p></div>
      <p className={`mt-1 text-2xl leading-tight font-bold ${over ? 'text-[#ffb39f]' : 'text-mint'}`}><Money paise={Math.abs(d.leftPaise)} /> {over ? 'over today' : 'left'}</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15" aria-hidden="true"><div className={`grow h-full rounded-full transition-[width] duration-500 ${over ? 'bg-[#ffb39f]' : 'bg-mint'}`} style={{ width: `${over ? 100 : d.dayPaise ? d.spentPaise / d.dayPaise * 100 : 0}%` }} /></div>
      <p className="mt-2 text-sm text-[#d5e4dc]">{!over ? d.spentPaise ? <>You have spent <Money paise={d.spentPaise} /> today.</> : 'Nothing spent today yet.' : d.tomorrowPaise === null ? 'Payday is tomorrow.' : <>From tomorrow it becomes <Money paise={d.tomorrowPaise} /> a day.</>}</p>
    </div>
  )
}
// Beside the figure when both fit, under it when the amounts are long or the screen is narrow.
const BESIDE = {
  short: ['@min-[18.5rem]:grid-cols-[minmax(0,1fr)_8.75rem]', '@min-[18.5rem]:mt-0 @min-[18.5rem]:border-t-0 @min-[18.5rem]:border-l @min-[18.5rem]:pt-0 @min-[18.5rem]:pl-2.5', '@min-[18.5rem]:grid-cols-1'],
  long: ['@min-[30rem]:grid-cols-[minmax(0,1fr)_12rem]', '@min-[30rem]:mt-0 @min-[30rem]:border-t-0 @min-[30rem]:border-l @min-[30rem]:pt-0 @min-[30rem]:pl-4', '@min-[30rem]:grid-cols-1']
}
export function PaydayPanel({ position: p, live }) {
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState(null)
  const openEntry = useEntry()
  const close = () => setSheet(null)
  const id = useId()
  const ready = p.status === 'ready'
  const headline = useRolling(ready ? p.availablePaise : p.liquidPaise)
  const short = ready && p.availablePaise < 0
  const { hidden } = useMoney()
  const length = paise => hidden ? 0 : formatMoney(paise).length
  const long = length(ready ? p.availablePaise : p.liquidPaise) > 7 || p.accounts.some(a => length(a.balancePaise) > 8)
  const [columns, beside, single] = BESIDE[long ? 'long' : 'short']
  const days = ready ? daysBetween(p.today, p.payday) : 0
  return (
    <>
    <section aria-labelledby={`${id}-title`} className="on-panel self-start rounded-card bg-linear-135 from-panel to-[#17695a] p-5 text-[#F6F7F3] md:p-7">
      <div className="@container"><div className={`grid gap-x-3 ${columns}`}>
      <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="font-semibold">{!ready ? 'Cash balance' : short ? 'Short before payday' : 'Available until payday'}</h2>
        {!live && <span className="rounded-full border border-mint/50 px-2.5 py-0.5 text-[13px] font-semibold text-mint">Live, as of today</span>}
      </div>
      <p className="mt-3 text-[36px] leading-none font-bold tracking-tight text-mint md:text-[40px]" data-testid="available"><Money paise={headline} /></p>
      <p className="mt-3 text-[#d5e4dc]">{ready ? `Next payday is ${formatDay(p.payday)}, ${days === 1 ? 'tomorrow' : `in ${days} days`}.` : <>Set your payday to see what is free after bills. <Link to="/settings" className="font-semibold text-mint underline underline-offset-4">Set payday</Link></>}</p>
      </div>
      {p.accounts.length > 0 && <InAccounts accounts={p.accounts} room={long ? 4 : 3} className={`mt-4 border-t border-white/15 pt-3 ${beside}`} listClassName={`grid gap-x-5 gap-y-1 @min-[17rem]:grid-cols-2 ${single}`} />}
      </div></div>
      {ready && <>
        <div className="mt-5 rounded-card border border-white/12 bg-[#0a2b25]/40 px-4 pt-3.5">
          <Today p={p} />
          <button type="button" onClick={() => setSheet({ asking: true })} className="-mx-4 mt-3.5 flex h-12 w-[calc(100%+32px)] items-center justify-between rounded-b-card border-t border-white/12 px-4 font-semibold text-mint">Can I afford this?<ChevronRight className="size-[18px]" aria-hidden="true" /></button>
        </div>
        <Allocation p={p} />
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="mt-5 -ml-2 flex min-h-11 items-center gap-2 rounded-card px-2 font-semibold text-mint">
          How this is worked out<ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <div id={id} hidden={!open} className="reveal pt-2">
          <dl>
            <Line label="Cash and savings" paise={p.liquidPaise} />
            <Line label="Reserved for goals" paise={p.reservedPaise} sign />
            <Line label="Unpaid commitments" paise={p.commitmentsPaise} sign note="Due before payday, and anything overdue" />
            <Line label="Card statements" paise={p.statementsPaise} sign note="Full remaining due, not just the minimum" />
            <Line label={short ? 'Shortfall' : 'Available until payday'} paise={p.availablePaise} strong />
          </dl>
          <p className="mt-3 max-w-[60ch] text-sm text-[#bcd3c8]">
            Future salary and unused credit are never counted.
            {p.availablePaise >= 0 && <> The daily amount shares the <Money paise={p.daily.startPaise} /> that was free this morning over {p.daily.daysLeft === 1 ? 'the last day' : `${p.daily.daysLeft} days`} before payday, today included. Planned bills do not use it up. Card purchases do.</>}
            {p.unbilledPaise > 0 && <> Card spending of <Money paise={p.unbilledPaise} /> is not on a statement yet, so it is left out.</>}
            {p.viaCardPaise > 0 && <> Bills of <Money paise={p.viaCardPaise} /> charged to a card are counted through its statement.</>}
          </p>
        </div>
      </>}
    </section>
    {sheet?.asking && <AffordSheet position={p} onClose={close} onBuy={paise => { close(); openEntry({ preset: { type: 'expense', amountPaise: toInput(paise) } }) }} onSave={targetPaise => setSheet({ targetPaise })} />}
    {sheet?.targetPaise && <GoalForm targetPaise={sheet.targetPaise} onClose={close} />}
    </>
  )
}
