import { ArrowRight, CalendarX, CircleAlert, CircleCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Glyph } from '../../components/Glyph.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, Section, useMonth } from '../../components/Page.jsx'
import { Empty, Loaded } from '../../components/Status.jsx'
import { toQuery } from '../../lib/api.js'
import { formatDate, formatMonth, monthRange } from '../../lib/dates.js'
import { useApi, useNames } from '../../lib/queries.js'
import { useMoney } from '../../lib/session.jsx'
import { categoryColour } from '../../lib/tones.js'
import { share } from '../overview/CategoryDonut.jsx'
import { MoneyFlow } from '../overview/MoneyFlow.jsx'
import { Change } from '../overview/OverviewPage.jsx'

const word = month => formatMonth(month).split(' ')[0]
function Compared({ data }) {
  const { money } = useMoney()
  const { previous } = data
  if (!previous.recorded) return <p className="py-4 text-muted">Nothing was recorded in {formatMonth(previous.month)}, so there is nothing to compare with yet.</p>
  const rows = [['Money in', data.incomePaise, previous.incomePaise], ['Money out', data.spentPaise, previous.spentPaise], ['Left over', data.keptPaise, previous.keptPaise]]
  const say = (now, before) => now === before ? 'Same' : `${money(Math.abs(now - before))} ${now > before ? 'more' : 'less'}`
  return (
    <table className="w-full table-fixed text-right"><thead className="text-sm text-muted"><tr className="border-b [&>th]:py-2.5 [&>th]:font-medium"><th className="w-[26%] text-left"><span className="sr-only">Figure</span></th><th>{word(data.month)}</th><th>{word(previous.month)}</th><th>Change</th></tr></thead>
      <tbody>{rows.map(([label, now, before]) => <tr key={label} className="border-b max-sm:text-sm [&>td]:py-3 [&>td]:pl-2"><th scope="row" className="text-left font-semibold">{label}</th><td><Money paise={now} className="font-semibold" /></td><td className="text-muted"><Money paise={before} /></td><td className="text-muted">{say(now, before)}</td></tr>)}</tbody></table>
  )
}
export function SummaryPage() {
  const month = useMonth(-1)
  const names = useNames()
  const query = useApi(`/summary${toQuery({ month: month.month })}`)
  const { from, to } = monthRange(month.month)
  return (
    <Page title="Monthly summary" month={month}>
      <Loaded query={query}>{data => {
        if (!data.count) return <Empty icon={CalendarX} title={`Nothing recorded in ${formatMonth(data.month)}`}>Choose another month, or add what you spent then with its own date.</Empty>
        const { budgets, biggest } = data
        const all = data.categories.reduce((n, c) => n + c.currentPaise, data.otherPaise)
        const kept = budgets.kept === budgets.total
        return (
          <div className="max-w-3xl space-y-10">
            <div className="-mt-2"><MoneyFlow month={data.month} totals={{ incomePaise: data.incomePaise, netSpendingPaise: data.spentPaise }} /></div>
            <Section title={`Compared with ${formatMonth(data.previous.month)}`}><Compared data={data} /></Section>
            <Section title="Biggest categories">
              {data.categories.length === 0 ? <p className="py-4 text-muted">No spending this month.</p> : (
                <ol className="divide-y">{data.categories.map(c => (
                  <li key={c.categoryId}><Link to={`/transactions?types=expense,refund&categoryId=${c.categoryId}&from=${from}&to=${to}`} className="row-hover -mx-2 flex items-center gap-3 rounded-card px-2 py-3">
                    <Glyph name={c.icon} colour={categoryColour(c.categoryId, names.categories)} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block text-sm text-muted">{share(c.currentPaise, all)} of spending</span></span>
                    <span className="text-right"><Money paise={c.currentPaise} className="block font-semibold" />{data.previous.recorded && <Change now={c.currentPaise} before={c.previousPaise} />}</span>
                  </Link></li>
                ))}
                {data.otherCount > 0 && <li className="flex justify-between py-3 text-muted"><span>{data.otherCount} more {data.otherCount === 1 ? 'category' : 'categories'}</span><Money paise={data.otherPaise} /></li>}</ol>
              )}
            </Section>
            <Section title="Worth knowing">
              <ul className="divide-y">
                {biggest && <li className="flex justify-between gap-4 py-3"><span className="min-w-0"><span className="block font-semibold">Largest expense</span><span className="block truncate text-sm text-muted">{biggest.merchant || names.category(biggest.categoryId)?.name}, {formatDate(biggest.localDate)}</span></span><Money paise={biggest.amountPaise} className="font-semibold" /></li>}
                <li className="flex justify-between gap-4 py-3"><span className="font-semibold">Spent on an average day</span><Money paise={data.perDayPaise} className="font-semibold" /></li>
                {budgets.total > 0 && <li className="flex items-center justify-between gap-4 py-3"><span className="font-semibold">Budgets kept</span><span className={`inline-flex items-center gap-1.5 font-semibold ${kept ? 'text-in' : 'text-danger'}`}>{kept ? <CircleCheck className="size-4" aria-hidden="true" /> : <CircleAlert className="size-4" aria-hidden="true" />}{budgets.kept} of {budgets.total}</span></li>}
                <li><Link to={`/transactions?from=${from}&to=${to}`} className="flex min-h-12 items-center justify-between gap-4 font-semibold text-brand">See all {data.count} {data.count === 1 ? 'transaction' : 'transactions'}<ArrowRight className="size-4" aria-hidden="true" /></Link></li>
              </ul>
            </Section>
          </div>
        )
      }}</Loaded>
    </Page>
  )
}
