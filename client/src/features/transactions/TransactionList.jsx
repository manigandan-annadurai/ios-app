import { Paperclip } from 'lucide-react'
import { Glyph as Disc } from '../../components/Glyph.jsx'
import { Money, SignedMoney } from '../../components/Money.jsx'
import { formatDate, formatDay } from '../../lib/dates.js'
import { isJustSaved } from '../../lib/motion.js'
import { useNames } from '../../lib/queries.js'
import { categoryColour, toneOf } from '../../lib/tones.js'
import { useEntry } from './EntryProvider.jsx'
import { describe, METHODS, TYPES } from './labels.js'

const Glyph = ({ t, names }) => <Disc name={names.category(t.categoryId)?.icon} type={t.type} colour={t.categoryId ? categoryColour(t.categoryId, names.categories) : `var(--${toneOf(t.type)})`} />
const Clip = ({ t }) => t.hasReceipt ? <span className="ml-1.5 inline-block align-[-2px] text-muted"><Paperclip className="size-3.5" aria-hidden="true" /><span className="sr-only">, has a receipt</span></span> : null
const WAY = { in: 1, out: -1, move: 0 }
// What came in minus what went out. Moves between your own accounts do not count.
function DayTotal({ rows }) {
  const counted = rows.filter(t => WAY[toneOf(t.type)])
  if (!counted.length) return null
  const paise = counted.reduce((n, t) => n + WAY[toneOf(t.type)] * t.amountPaise, 0)
  return <span className={paise > 0 ? 'text-in' : paise < 0 ? 'text-out' : ''}><span className="sr-only">Day total </span><Money paise={paise} plus /></span>
}

// A split payment shows what left the account, then the part that is yours.
const Amount = ({ t }) => <span className="text-right"><SignedMoney transaction={t} />{t.sharedPaise > 0 && <span className="block text-xs text-muted">your share <Money paise={t.amountPaise - t.sharedPaise} /></span>}</span>

// A table on wide screens, and lists grouped by day on narrow ones.
// before and after say that more entries exist past an end, so the day there may be cut short and gets no total.
export function TransactionList({ items, showYear, before, after }) {
  const names = useNames()
  const openEntry = useEntry()
  const days = Object.entries(Object.groupBy(items, t => t.localDate))
  const edit = t => openEntry({ transaction: t })
  return (
    <>
      <table className="hidden w-full table-fixed text-left md:table">
        <thead className="text-sm text-muted">
          <tr className="border-b [&>th]:py-2.5 [&>th]:pr-4 [&>th]:font-medium"><th className={showYear ? 'w-[116px]' : 'w-[88px]'}>Date</th><th>Merchant</th><th className="w-[20%]">Category</th><th className="w-[20%]">Account</th><th className="hidden w-[128px] lg:table-cell">Method</th><th className="w-[148px] pr-0! text-right">Amount</th></tr>
        </thead>
        <tbody>
          {items.map(t => {
            const { title, sub } = describe(t, names)
            const moves = t.type === 'transfer' || t.type === 'repayment'
            return (
              <tr key={t.id} data-tone={toneOf(t.type)} className={`${isJustSaved(t.id) ? 'just-saved' : ''} row-hover relative border-b [&>td]:truncate [&>td]:py-3 [&>td]:pr-4`}>
                <td className="text-muted">{formatDate(t.localDate)}{showYear && ` ’${t.localDate.slice(2, 4)}`}</td>
                <td><button type="button" onClick={() => edit(t)} aria-label={`Edit ${title}, ${formatDate(t.localDate)}`} className="flex max-w-full items-center gap-3 text-left font-semibold after:absolute after:inset-0"><Glyph t={t} names={names} /><span className="truncate">{title}<Clip t={t} /></span></button></td>
                <td className="text-muted">{moves ? TYPES[t.type] : sub}</td>
                <td className="text-muted">{moves ? sub : names.account(t.accountId)?.name}</td>
                <td className="hidden text-muted lg:table-cell">{moves ? '' : METHODS[t.method]}</td>
                <td className="pr-0! text-right"><Amount t={t} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="stagger md:hidden">
        {days.map(([date, rows], i) => (
          <section key={date}>
            <h3 className="flex justify-between gap-4 border-b pt-5 pb-2 text-sm font-semibold text-muted">{formatDay(date)}{!(before && i === 0) && !(after && i === days.length - 1) && <DayTotal rows={rows} />}</h3>
            <ul className="divide-y">
              {rows.map(t => {
                const { title, sub } = describe(t, names)
                const account = names.account(t.accountId)?.name
                return (
                  <li key={t.id} data-tone={toneOf(t.type)} className={isJustSaved(t.id) ? 'just-saved' : ''}>
                    <button type="button" onClick={() => edit(t)} className="flex w-full items-center gap-3 py-3 text-left">
                      <Glyph t={t} names={names} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{title}<Clip t={t} /></span><span className="block truncate text-sm text-muted">{['transfer', 'repayment'].includes(t.type) ? sub : [sub !== title && sub, account].filter(Boolean).join(', ')}</span></span>
                      <Amount t={t} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
export const Totals = ({ data }) => (
  <p className="text-sm text-muted" aria-live="polite">
    {data.count} {data.count === 1 ? 'transaction' : 'transactions'}<span className="mx-2 text-line-strong">|</span>Net spending <Money paise={data.netSpendingPaise} className="font-semibold text-out" />
    {data.incomePaise > 0 && <><span className="mx-2 text-line-strong">|</span>Income <Money paise={data.incomePaise} className="font-semibold text-in" /></>}
  </p>
)
