import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '../../components/Button.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, PageAction, Section } from '../../components/Page.jsx'
import { Badge, Loaded } from '../../components/Status.jsx'
import { formatFullDate } from '../../lib/dates.js'
import { useAccounts, useApi, useNames } from '../../lib/queries.js'
import { useEntry } from '../transactions/EntryProvider.jsx'
import { TransactionList } from '../transactions/TransactionList.jsx'
import { AccountForm, StatementForm } from './AccountForms.jsx'
import { CreditUse, Fact, StatementFacts } from './CardFacts.jsx'

const KIND = { savings: 'Savings', cash: 'Cash', credit: 'Credit card' }
export function AccountPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const names = useNames()
  const openEntry = useEntry()
  const query = useApi(`/accounts/${id}`, { retry: false })
  const activity = useApi(`/transactions?accountId=${id}&limit=10`, { enabled: Boolean(query.data) })
  const liquid = (useAccounts().data ?? []).filter(a => a.type !== 'credit' && !a.archived)
  const [editing, setEditing] = useState(false)
  const [statement, setStatement] = useState(null)
  const a = query.data
  return (
    <Page title={a?.name ?? 'Account'} line={a && KIND[a.type]} actions={a && <PageAction icon={Pencil} onClick={() => setEditing(true)}>Edit</PageAction>}>
      <Link to="/accounts" data-web-back className="mb-6 -mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />All accounts</Link>
      <Loaded query={query}>{() => (
        <div className="space-y-12">
          {a.type !== 'credit' ? (
            <div>{a.archived && <Badge>Archived</Badge>}<p className="text-sm text-muted">Balance</p><p className="text-[36px] leading-tight font-bold tracking-tight"><Money paise={a.balancePaise} /></p>
              <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4"><Fact label="Reserved for goals"><Money paise={a.reservedPaise} /></Fact><Fact label="Not reserved"><Money paise={a.freePaise} /></Fact><Fact label="Opening balance"><Money paise={a.openingPaise} /></Fact></dl></div>
          ) : <>
            <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
              <div>{a.archived && <Badge>Archived</Badge>}<p className="text-sm text-muted">Outstanding now</p><p className="mb-4 text-[36px] leading-tight font-bold tracking-tight"><Money paise={a.outstandingPaise} /></p><CreditUse account={a} /></div>
              <div className="space-y-5">
                {a.statement ? <StatementFacts statement={a.statement} /> : <p className="text-muted">No statement yet. Add one so the bill is set aside before payday.</p>}
                {liquid.length > 0 && !a.archived && <Button look="secondary" onClick={() => openEntry({ preset: { type: 'repayment', accountId: liquid[0].id, toAccountId: a.id } })}>Repay card</Button>}
              </div>
            </div>
            <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
              <Section title="Statements" aside={<Button look="quiet" size="sm" icon={Plus} onClick={() => setStatement({})}>Add statement</Button>}>
                {a.statements.length ? <ul className="divide-y">{a.statements.map(s => (
                  <li key={s.id}><button type="button" onClick={() => setStatement(s)} className="row-hover -mx-2 flex w-[calc(100%+16px)] items-center justify-between gap-4 rounded-card px-2 py-3 text-left"><span><span className="block font-semibold">{formatFullDate(s.statementDate)}</span><span className="block text-sm text-muted">Due {formatFullDate(s.dueDate)}, minimum <Money paise={s.minimumDuePaise} /></span></span><Money paise={s.balancePaise} className="font-semibold" /></button></li>
                ))}</ul> : <p className="py-6 text-muted">Statements you add appear here.</p>}
              </Section>
              <Section title="Payment history">
                {a.payments.length ? <ul className="divide-y">{a.payments.map(t => (
                  <li key={t.id}><button type="button" onClick={() => openEntry({ transaction: t })} className="row-hover -mx-2 flex w-[calc(100%+16px)] items-center justify-between gap-4 rounded-card px-2 py-3 text-left"><span><span className="block font-semibold">{formatFullDate(t.localDate)}</span><span className="block text-sm text-muted">From {names.account(t.accountId)?.name}</span></span><Money paise={t.amountPaise} className="font-semibold" /></button></li>
                ))}</ul> : <p className="py-6 text-muted">Repayments to this card appear here.</p>}
              </Section>
            </div>
          </>}
          <Section title="Activity" aside={<Link to={`/transactions?accountId=${id}`} className="link text-sm">All transactions</Link>}>
            <Loaded query={activity}>{data => data.items.length ? <TransactionList items={data.items} showYear /> : <p className="py-6 text-muted">Nothing logged on this account yet.</p>}</Loaded>
          </Section>
        </div>
      )}</Loaded>
      {editing && <AccountForm account={a} onClose={() => setEditing(false)} onDeleted={() => navigate('/accounts', { replace: true })} />}
      {statement && <StatementForm account={a} statement={statement.id ? statement : null} onClose={() => setStatement(null)} />}
    </Page>
  )
}
