import { CategoryIcon } from '../../components/CategoryIcon.jsx'
import { Money, SignedMoney } from '../../components/Money.jsx'
import { formatDate, formatDay } from '../../lib/dates.js'
import { isJustSaved } from '../../lib/motion.js'
import { useNames } from '../../lib/queries.js'
import { useEntry } from './EntryProvider.jsx'
import { describe, METHODS, TYPES } from './labels.js'

const Glyph = ({ t, names }) => <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sunken text-brand"><CategoryIcon name={names.category(t.categoryId)?.icon} type={t.type} /></span>

// A split payment shows what left the account, then the part that is yours.
const Amount = ({ t }) => <span className="text-right"><SignedMoney transaction={t} />{t.sharedPaise > 0 && <span className="block text-xs text-muted">your share <Money paise={t.amountPaise - t.sharedPaise} /></span>}</span>

// A table on wide screens, and lists grouped by day on narrow ones.
export function TransactionList({ items, showYear }) {
  const names = useNames()
  const openEntry = useEntry()
  const days = Object.entries(Object.groupBy(items, t => t.localDate))
  const edit = t => openEntry({ transaction: t })
  return (
    <>
      <table className="hidden w-full table-fixed text-left md:table">
        <thead className="text-sm text-muted">
          <tr className="border-b [&>th]:py-2.5 [&>th]:pr-4 [&>th]:font-medium"><th className={showYear ? 'w-[116px]' : 'w-[88px]'}>Date</th><th>Merchant</th><th className="w-[20%]">Category</th><th className="w-[20%]">Account</th><th className="hidden w-[128px] lg:table-cell">Method</th><th className="w-[124px] pr-0! text-right">Amount</th></tr>
        </thead>
        <tbody>
          {items.map(t => {
            const { title, sub } = describe(t, names)
            const moves = t.type === 'transfer' || t.type === 'repayment'
            return (
              <tr key={t.id} className={`${isJustSaved(t.id) ? 'just-saved' : ''} row-hover relative border-b [&>td]:truncate [&>td]:py-3 [&>td]:pr-4`}>
                <td className="text-muted">{formatDate(t.localDate)}{showYear && ` ’${t.localDate.slice(2, 4)}`}</td>
                <td><button type="button" onClick={() => edit(t)} aria-label={`Edit ${title}, ${formatDate(t.localDate)}`} className="flex max-w-full items-center gap-3 text-left font-semibold after:absolute after:inset-0"><Glyph t={t} names={names} /><span className="truncate">{title}</span></button></td>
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
        {days.map(([date, rows]) => (
          <section key={date}>
            <h3 className="border-b pt-5 pb-2 text-sm font-semibold text-muted">{formatDay(date)}</h3>
            <ul className="divide-y">
              {rows.map(t => {
                const { title, sub } = describe(t, names)
                const account = names.account(t.accountId)?.name
                return (
                  <li key={t.id} className={isJustSaved(t.id) ? 'just-saved' : ''}>
                    <button type="button" onClick={() => edit(t)} className="flex w-full items-center gap-3 py-3 text-left">
                      <Glyph t={t} names={names} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{title}</span><span className="block truncate text-sm text-muted">{['transfer', 'repayment'].includes(t.type) ? sub : [sub !== title && sub, account].filter(Boolean).join(', ')}</span></span>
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
    {data.count} {data.count === 1 ? 'transaction' : 'transactions'}<span className="mx-2 text-line-strong">|</span>Net spending <Money paise={data.netSpendingPaise} className="font-semibold text-ink" />
    {data.incomePaise > 0 && <><span className="mx-2 text-line-strong">|</span>Income <Money paise={data.incomePaise} className="font-semibold text-ink" /></>}
  </p>
)
