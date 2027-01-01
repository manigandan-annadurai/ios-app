import { ArrowLeftRight, Banknote, CreditCard, Landmark, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, PageAction, Section } from '../../components/Page.jsx'
import { Badge, Empty, Loaded } from '../../components/Status.jsx'
import { useAccounts } from '../../lib/queries.js'
import { useEntry } from '../transactions/EntryProvider.jsx'
import { AccountForm } from './AccountForms.jsx'
import { CreditUse, StatementFacts } from './CardFacts.jsx'
import { AddMoney, SelfTransfer } from './SelfTransfer.jsx'

const total = (rows, key) => rows.reduce((n, a) => n + a[key], 0)
export function AccountsPage() {
  const query = useAccounts()
  const openEntry = useEntry()
  const [adding, setAdding] = useState(false)
  return (
    <Page title="Accounts" line={query.data && <>Total <Money paise={total(query.data.filter(a => !a.archived && a.type !== 'credit'), 'balancePaise')} /></>} actions={<PageAction icon={Plus} short="Add" onClick={() => setAdding(true)}>Add account</PageAction>}>
      <Loaded query={query}>{accounts => {
        const active = accounts.filter(a => !a.archived)
        const liquid = active.filter(a => a.type !== 'credit')
        const cards = active.filter(a => a.type === 'credit')
        const archived = accounts.filter(a => a.archived)
        if (!accounts.length) return <Empty icon={Landmark} title="No accounts yet" action={<Button onClick={() => setAdding(true)}>Add account</Button>}>Add the places you keep money, and any credit cards.</Empty>
        return (
          <div className="space-y-12">
            <Section title="Cash and savings" aside={liquid.length > 1 && <Button look="quiet" size="sm" icon={ArrowLeftRight} onClick={() => openEntry({ preset: { type: 'transfer', accountId: liquid[0].id, toAccountId: liquid[1].id } })}>Transfer</Button>}>
              {liquid.length ? <>
                <ul className="stagger divide-y">{liquid.map(a => {
                  const Icon = a.type === 'cash' ? Banknote : Landmark
                  return (
                    <li key={a.id}><Link to={`/accounts/${a.id}`} className="row-hover -mx-2 flex items-center gap-4 rounded-card px-2 py-4">
                      <Icon className="size-5 shrink-0 text-brand" strokeWidth={1.8} aria-hidden="true" />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{a.name}</span><span className="block text-sm text-muted">{a.type === 'cash' ? 'Cash' : 'Savings'}{a.reservedPaise > 0 && <>, <Money paise={a.reservedPaise} /> reserved for goals</>}</span></span>
                      <span className="text-right"><Money paise={a.balancePaise} className={`text-lg font-bold ${a.balancePaise < 0 ? 'text-danger' : ''}`} />{a.freePaise < 0 && a.reservedPaise > 0 && <span className="mt-1 block"><Badge tone="warn">Below reserved amount</Badge></span>}</span>
                    </Link><AddMoney account={a} /></li>
                  )
                })}</ul>
                <p className="flex justify-between border-t-2 border-ink/70 py-3 font-bold"><span>Total</span><Money paise={total(liquid, 'balancePaise')} /></p>
                <SelfTransfer accounts={liquid} />
              </> : <p className="py-6 text-muted">Add a cash or savings account to track what you can spend.</p>}
            </Section>
            <Section title="Credit cards">
              {cards.length ? <ul className="stagger divide-y">{cards.map(a => (
                <li key={a.id} className="grid gap-x-10 gap-y-6 py-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
                  <div>
                    <Link to={`/accounts/${a.id}`} className="inline-flex items-center gap-3 font-semibold hover:underline"><CreditCard className="size-5 text-brand" strokeWidth={1.8} aria-hidden="true" />{a.name}</Link>
                    <p className="mt-3 text-sm text-muted">Outstanding now</p>
                    <p className="mb-4 text-[28px] leading-tight font-bold tracking-tight"><Money paise={a.outstandingPaise} /></p>
                    <CreditUse account={a} />
                  </div>
                  <div className="flex flex-col items-start gap-5">
                    {a.statement ? <StatementFacts statement={a.statement} /> : <p className="text-muted">No statement yet. Add one so the bill is set aside before payday.</p>}
                    <div className="flex flex-wrap gap-3">
                      {liquid.length > 0 && a.outstandingPaise > 0 && <Button look="secondary" onClick={() => openEntry({ preset: { type: 'repayment', accountId: liquid[0].id, toAccountId: a.id } })}>Repay card</Button>}
                      <Link to={`/accounts/${a.id}`} className="link inline-flex min-h-11 items-center">Statements and payments</Link>
                    </div>
                  </div>
                </li>
              ))}</ul> : <p className="py-6 text-muted">No credit cards. Add one to track what you owe apart from your cash.</p>}
            </Section>
            {archived.length > 0 && <Section title="Archived"><ul className="divide-y">{archived.map(a => <li key={a.id}><Link to={`/accounts/${a.id}`} className="flex min-h-12 items-center justify-between font-medium text-muted hover:underline">{a.name}<Money paise={a.balancePaise} /></Link></li>)}</ul></Section>}
          </div>
        )
      }}</Loaded>
      {adding && <AccountForm onClose={() => setAdding(false)} />}
    </Page>
  )
}
