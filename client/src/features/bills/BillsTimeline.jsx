import { BanknoteArrowDown, CircleAlert, Wallet } from 'lucide-react'
import { Money } from '../../components/Money.jsx'
import { Section } from '../../components/Page.jsx'
import { formatDay } from '../../lib/dates.js'
import { owed } from '../../lib/overdue.js'

function Stop({ mark, children, last }) {
  return (
    <li className={`relative flex gap-3.5 ${last ? '' : 'pb-5'}`}>
      {!last && <span className="absolute top-10 bottom-0 left-[19px] w-0.5 bg-line-strong/50" aria-hidden="true" />}
      <div className="w-10 shrink-0">{mark}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  )
}
const Mark = ({ icon: Icon, className }) => <span className={`grid size-10 place-items-center rounded-full ${className}`}><Icon className="size-[18px]" strokeWidth={1.9} aria-hidden="true" /></span>
const Left = ({ paise }) => paise < 0 ? <span className="font-semibold text-danger">Short by <Money paise={-paise} /></span> : <span><Money paise={paise} /> left</span>

// The money held today, then what is left after each bill until payday. It starts and ends with the figures on Overview:
// goals are taken off first, and a bill charged to a card counts through that card's statement.
// steps are [{ key, items, render(left) }] in the order they fall due, late ones first.
export function BillsTimeline({ position: p, steps }) {
  const items = steps.flatMap(s => s.items)
  let left = p.liquidPaise - p.reservedPaise
  const start = left
  const stops = steps.map(s => { left -= owed(s.items); return { ...s, left } })
  return (
    <Section title="Until payday" aside={items.length > 0 && <span className="text-sm text-muted">{items.length} to pay, <Money paise={owed(items)} className="font-bold text-ink" /></span>}>
      <ol className="pt-4" aria-label="From today to payday">
        <Stop mark={<Mark icon={Wallet} className="bg-brand text-on-brand" />}>
          <p className="flex flex-wrap justify-between gap-x-3 font-semibold"><span>Today</span><Money paise={start} /></p>
          <p className="text-sm text-muted">In your accounts{p.reservedPaise > 0 && <>, after <Money paise={p.reservedPaise} /> for goals</>}</p>
        </Stop>
        {stops.map(s => <Stop key={s.key} mark={s.mark}>{s.render(s.items.every(o => o.viaCard) ? null : <Left paise={s.left} />)}</Stop>)}
        <Stop last mark={<Mark icon={left < 0 ? CircleAlert : BanknoteArrowDown} className={left < 0 ? 'bg-danger-soft text-danger' : 'bg-in text-on-tone'} />}>
          <div data-testid="until-payday" className={`rounded-card px-3.5 py-3 ${left < 0 ? 'bg-danger-soft' : 'bg-brand-soft'}`}>
            <p className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold">Payday</span><span>{formatDay(p.payday)}</span></p>
            <p className="mt-0.5">{left < 0 ? <><Money paise={-left} className="text-xl font-bold text-danger" /> short before then</> : <><Money paise={left} className="text-xl font-bold text-brand" /> free until then</>}</p>
            {items.length === 0 && <p className="mt-0.5 text-sm text-muted">Nothing else is due before payday.</p>}
          </div>
        </Stop>
      </ol>
    </Section>
  )
}
