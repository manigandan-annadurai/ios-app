import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Money } from '../../components/Money.jsx'
import { formatMonth } from '../../lib/dates.js'

// Income beside net spending for the month. Transfers and card repayments are neither.
export function MoneyFlow({ month, live, totals }) {
  const came = totals.incomePaise
  const went = Math.max(0, totals.netSpendingPaise)
  if (!came && !went) return null
  const kept = came - went
  const when = live ? 'this month' : `in ${formatMonth(month)}`
  return (
    <section aria-label={`Money in and out ${when}`} className="mt-8 rounded-card border bg-surface p-4 md:p-5" data-testid="money-flow">
      <dl className="grid grid-cols-2 gap-4">
        <div className="min-w-0"><dt className="flex items-center gap-1.5 text-sm font-semibold text-in"><ArrowDownLeft className="size-4" strokeWidth={2.4} aria-hidden="true" />Money in</dt><dd className="mt-0.5 text-[22px] leading-tight font-bold tracking-tight text-in"><Money paise={came} plus /></dd></div>
        <div className="min-w-0"><dt className="flex items-center gap-1.5 text-sm font-semibold text-out"><ArrowUpRight className="size-4" strokeWidth={2.4} aria-hidden="true" />Money out</dt><dd className="mt-0.5 text-[22px] leading-tight font-bold tracking-tight text-out"><Money paise={-went} /></dd></div>
      </dl>
      <div className="grow mt-3.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{[[came, 'bg-in'], [went, 'bg-out']].filter(([v]) => v > 0).map(([v, tone]) => <span key={tone} className={`min-w-1.5 transition-[flex-grow] duration-500 ${tone}`} style={{ flexGrow: v / (came + went), flexBasis: 0 }} />)}</div>
      <p className="mt-2.5 text-sm text-muted">{!came ? `No income recorded ${when}.` : kept >= 0 ? <>You kept <Money paise={kept} className="font-semibold text-ink" /> of what came in {when}.</> : <>You spent <Money paise={-kept} className="font-semibold text-ink" /> more than came in {when}.</>}</p>
    </section>
  )
}
