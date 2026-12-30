import { useMutation } from '@tanstack/react-query'
import { HandCoins } from 'lucide-react'
import { Button } from '../../components/Button.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, Section } from '../../components/Page.jsx'
import { Empty, Loaded } from '../../components/Status.jsx'
import { api } from '../../lib/api.js'
import { formatFullDate } from '../../lib/dates.js'
import { toInput } from '../../lib/money.js'
import { useApi, useNames } from '../../lib/queries.js'
import { useEntry } from '../transactions/EntryProvider.jsx'

export function OwedPage() {
  const query = useApi('/owed')
  const names = useNames()
  const openEntry = useEntry()
  const edit = useMutation({ mutationFn: id => api.get(`/transactions/${id}`), onSuccess: transaction => openEntry({ transaction }) })
  return (
    <Page title="Owed to you" line={query.data && (query.data.people.length ? <><Money paise={query.data.totalPaise} /> from {query.data.people.length} {query.data.people.length === 1 ? 'person' : 'people'}</> : 'Nothing owed')}>
      {edit.isError && <p role="alert" className="mb-4 text-sm font-medium text-danger">{edit.error.message}</p>}
      <Loaded query={query}>{data => !data.people.length ? (
        <Empty icon={HandCoins} title="Nobody owes you anything" action={<Button onClick={() => openEntry()}>Add transaction</Button>}>When you pay for others, add the expense and choose “Split with others”. What they owe is listed here until they pay you back.</Empty>
      ) : (
        <div className="space-y-10">
          <p className="text-muted">People owe you <Money paise={data.totalPaise} className="font-semibold text-ink" /> in total. It is not counted as money you can spend until it is paid back.</p>
          {data.people.map(p => (
            <Section key={p.name} title={p.name} aside={<Money paise={p.remainingPaise} className="font-bold" />}>
              <ul className="divide-y">{p.items.map(i => {
                const title = i.merchant || names.category(i.categoryId)?.name || 'Expense'
                return (
                  <li key={i.shareId} className="flex items-center gap-3 py-3">
                    <button type="button" onClick={() => edit.mutate(i.transactionId)} className="min-w-0 flex-1 text-left"><span className="block truncate font-semibold">{title}</span><span className="block text-sm text-muted">{formatFullDate(i.localDate)}{i.paidPaise > 0 && <>, <Money paise={i.paidPaise} /> of <Money paise={i.amountPaise} /> paid back</>}</span></button>
                    <Money paise={i.remainingPaise} className="font-semibold" />
                    <Button look="secondary" size="sm" aria-label={`Paid back: ${p.name}, ${title}`} onClick={() => openEntry({ preset: { type: 'payback', shareOfId: i.transactionId, shareId: i.shareId, merchant: p.name, amountPaise: toInput(i.remainingPaise) } })}>Paid back</Button>
                  </li>
                )
              })}</ul>
            </Section>
          ))}
          <p className="text-sm text-muted">If someone is not going to pay, open the expense and remove them. Their part then counts as your spending.</p>
        </div>
      )}</Loaded>
    </Page>
  )
}
