import { CalendarClock, ChevronRight, CircleAlert, CircleCheck, Plus, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton } from '../../components/Button.jsx'
import { Glyph } from '../../components/Glyph.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, PageAction, Section } from '../../components/Page.jsx'
import { Badge, Empty, Loaded, Progress } from '../../components/Status.jsx'
import { daysBetween, dueText, lateText, formatDate, formatDay } from '../../lib/dates.js'
import { toInput } from '../../lib/money.js'
import { groupLate, owed } from '../../lib/overdue.js'
import { useApi, useNames } from '../../lib/queries.js'
import { categoryColour } from '../../lib/tones.js'
import { useEntry } from '../transactions/EntryProvider.jsx'
import { BillsTimeline } from './BillsTimeline.jsx'
import { CommitmentForm, CommitmentSheet, EVERY, KINDS } from './CommitmentSheets.jsx'
import { AdjustSheet, PaySheet } from './PaySheet.jsx'

export function BillsPage() {
  const query = useApi('/bills')
  const position = useApi('/overview').data?.position
  const names = useNames()
  const openEntry = useEntry()
  const [sheet, setSheet] = useState(null)
  const [all, setAll] = useState(false)
  const overdue = (query.data?.obligations ?? []).filter(o => o.overdue)
  const close = () => setSheet(null)
  const liquid = names.accounts.filter(a => a.type !== 'credit' && !a.archived)
  return (
    <Page title="Bills & debt" alert={overdue.length > 0} line={query.data && (overdue.length ? <>{overdue.length} overdue, <Money paise={owed(overdue)} /></> : 'Nothing overdue')} actions={<PageAction icon={Plus} short="Add" onClick={() => setSheet({ form: true })}>Add commitment</PageAction>}>
      <Loaded query={query}>{data => {
        const { today, obligations, occurrences, commitments } = data
        const find = id => occurrences.find(o => o.id === id)
        const payday = position?.payday
        const late = obligations.filter(o => o.overdue)
        const soon = obligations.filter(o => !o.overdue && payday && o.dueDate < payday)
        const near = o => all || daysBetween(today, o.dueDate) <= 35
        const after = obligations.filter(o => !o.overdue && !soon.includes(o))
        const later = after.filter(near)
        const expected = occurrences.filter(o => o.incoming && o.remainingPaise > 0)
        const income = expected.filter(near)
        const more = after.length - later.length + expected.length - income.length
        const active = commitments.filter(c => !c.stoppedOn)
        const stopped = commitments.filter(c => c.stoppedOn)

        const icon = (o, statement) => <Glyph name={names.category(o.categoryId)?.icon} type={statement ? 'repayment' : undefined} colour={statement ? 'var(--move)' : categoryColour(o.categoryId, names.categories)} className="size-10" />
        const amounts = (o, statement) => <div className="text-right"><Money paise={o.remainingPaise} className="font-semibold" />{o.paidPaise > 0 && <p className="text-sm text-muted"><Money paise={o.paidPaise} /> paid of <Money paise={o.amountPaise} /></p>}{statement && o.minimumRemainingPaise > 0 && <p className="text-sm text-muted">Minimum <Money paise={o.minimumRemainingPaise} /></p>}</div>
        const repay = o => openEntry({ preset: { type: 'repayment', toAccountId: o.accountId, accountId: liquid[0].id, amountPaise: toInput(o.remainingPaise) } })
        const actions = (o, statement, look) => statement
          ? <Button look="secondary" {...look} disabled={!liquid.length} aria-label={`Repay ${o.name}, ${formatDate(o.dueDate)}`} onClick={() => repay(o)}>Repay</Button>
          : <><Button look="secondary" {...look} aria-label={`${o.incoming ? 'Mark received' : 'Mark paid'}: ${o.name}, ${formatDate(o.dueDate)}`} onClick={() => setSheet({ pay: find(o.id) })}>{o.incoming ? 'Mark received' : 'Mark paid'}</Button><IconButton label={`Change or skip ${o.name}, ${formatDate(o.dueDate)}`} icon={SlidersHorizontal} onClick={() => setSheet({ adjust: find(o.id) })} /></>
        const row = (o, statement) => (
          <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-3 py-4">
            {icon(o, statement)}
            <div className="min-w-0 flex-1 basis-28">
              <p className="font-semibold">{o.name}{statement && <span className="font-normal text-muted"> statement</span>}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">{formatDay(o.dueDate)}{o.dueDate < today ? <Badge tone="bad" icon={CircleAlert}>{dueText(o.dueDate, today)}</Badge> : <span>{dueText(o.dueDate, today)}</span>}{o.instalments && <span>Instalment {o.number} of {o.instalments}</span>}{o.viaCard && <Badge>Counted in card statement</Badge>}</p>
            </div>
            {amounts(o, statement)}
            <div className="flex gap-1 max-sm:w-full">{actions(o, statement, { className: 'max-sm:flex-1' })}</div>
          </li>
        )
        const group = (title, rows) => rows.length > 0 && <Section title={title} aside={<Money paise={owed(rows)} className="font-bold" />}><ul className="stagger divide-y">{rows.map(o => row(o, o.kind === 'statement'))}</ul></Section>
        // One line for each late date. The button moves below only when a long amount needs the space.
        const lateRow = o => (
          <li key={o.id} className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 py-2">
            <div className="min-w-0 flex-1 basis-20"><p className="font-semibold whitespace-nowrap">{formatDay(o.dueDate)}</p><p className="text-sm whitespace-nowrap text-danger">{lateText(o.dueDate, today)}</p>{o.viaCard && <Badge>Counted in card statement</Badge>}</div>
            {amounts(o, o.kind === 'statement')}
            <div className="flex items-center">{actions(o, o.kind === 'statement', { size: 'sm' })}</div>
          </li>
        )
        const lateNote = ({ items }) => {
          const [first, last] = [items[0], items.at(-1)]
          const inOrder = first.instalments && last.number - first.number === items.length - 1
          return inOrder ? `Instalments ${first.number} to ${last.number} of ${first.instalments}` : `${items.length} dates not paid, since ${formatDate(first.dueDate)}`
        }
        const lateGroup = g => g.items.length === 1 ? row(g.items[0], g.items[0].kind === 'statement') : (
          <li key={g.key} className="py-4">
            <div className="flex items-center gap-3">{icon(g.items[0], g.items[0].kind === 'statement')}
              <div className="min-w-0 flex-1"><p className="font-semibold">{g.name}</p><p className="mt-0.5 text-sm text-muted">{lateNote(g)}</p></div>
              <Money paise={g.remainingPaise} className="font-semibold" /></div>
            <ul aria-label={`Overdue dates for ${g.name}`} className="mt-2 ml-5 divide-y border-l-2 border-danger pl-4">{g.items.map(lateRow)}</ul>
          </li>
        )
        // The same bills as stops on the line to payday. A bill missed more than once keeps its dates together.
        const change = o => (
          <button type="button" aria-label={`Change or skip ${o.name}, ${formatDate(o.dueDate)}`} onClick={() => setSheet({ adjust: find(o.id) })} className="flex items-center gap-0.5 rounded-card text-left font-semibold">{o.name}<ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" /></button>
        )
        const stop = (o, left) => {
          const statement = o.kind === 'statement'
          return (
            <>
              <div className="flex flex-wrap justify-between gap-x-3">{statement ? <span className="font-semibold">{o.name} statement</span> : change(o)}<Money paise={-o.remainingPaise} className="font-semibold" /></div>
              <p className="flex flex-wrap justify-between gap-x-3 text-sm text-muted"><span>{formatDay(o.dueDate)}, {o.overdue ? <strong className="text-danger">{lateText(o.dueDate, today)}</strong> : dueText(o.dueDate, today).replace(/^Due /, '')}</span>{left}</p>
              {o.instalments && <p className="text-sm text-muted">Instalment {o.number} of {o.instalments}</p>}
              {o.paidPaise > 0 && <p className="text-sm text-muted"><Money paise={o.paidPaise} /> paid of <Money paise={o.amountPaise} /></p>}
              {statement && o.minimumRemainingPaise > 0 && <p className="text-sm text-muted">Minimum <Money paise={o.minimumRemainingPaise} /></p>}
              {o.viaCard && <p className="mt-1"><Badge>Counted in card statement</Badge></p>}
              <div className="mt-2 flex">{statement
                ? <Button look="secondary" size="sm" disabled={!liquid.length} aria-label={`Repay ${o.name}, ${formatDate(o.dueDate)}`} onClick={() => repay(o)}>Repay</Button>
                : <Button look="secondary" size="sm" aria-label={`Mark paid: ${o.name}, ${formatDate(o.dueDate)}`} onClick={() => setSheet({ pay: find(o.id) })}>Mark paid</Button>}</div>
            </>
          )
        }
        const lateStop = (g, left) => (
          <>
            <div className="flex flex-wrap justify-between gap-x-3 font-semibold"><span>{g.name}</span><Money paise={-g.remainingPaise} /></div>
            <p className="flex flex-wrap justify-between gap-x-3 text-sm text-muted"><span>{lateNote(g)}</span>{left}</p>
            <ul aria-label={`Overdue dates for ${g.name}`} className="mt-1 divide-y">{g.items.map(lateRow)}</ul>
          </>
        )
        const steps = () => [
          ...groupLate(late).map(g => ({ key: g.key, items: g.items, mark: icon(g.items[0], g.items[0].kind === 'statement'), render: left => g.items.length === 1 ? stop(g.items[0], left) : lateStop(g, left) })),
          ...soon.map(o => ({ key: o.id, items: [o], mark: icon(o, o.kind === 'statement'), render: left => stop(o, left) }))
        ]
        const commitmentRow = c => (
          <li key={c.id}><button type="button" onClick={() => setSheet({ view: c.id })} className="row-hover -mx-2 flex w-[calc(100%+16px)] items-center gap-4 rounded-card px-2 py-4 text-left">
            {icon(c)}
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block text-sm text-muted">{KINDS[c.kind]}, {EVERY[c.intervalMonths].toLowerCase()}{c.nextDueDate && `, next ${formatDate(c.nextDueDate)}`}</span>
              {c.progress && <span className="mt-2 block max-w-xs"><Progress value={c.progress.paid} max={c.progress.total} label={`${c.name} instalments paid`} colour={categoryColour(c.categoryId, names.categories)} /><span className="mt-1 block text-sm text-muted">{c.progress.paid} of {c.progress.total} paid, <Money paise={c.progress.remainingPaise} /> left</span></span>}</span>
            <span className="text-right"><Money paise={c.amountPaise} plus={c.incoming} className={`font-semibold ${c.incoming ? 'text-in' : ''}`} />{c.overduePaise > 0 && <span className="block text-sm text-danger"><Money paise={c.overduePaise} /> overdue</span>}</span>
            <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
          </button></li>
        )
        const viewed = commitments.find(c => c.id === sheet?.view)
        return (
          <>
            {commitments.length === 0 && obligations.length === 0 ? (
              <Empty icon={CalendarClock} title="No bills set up" action={<Button onClick={() => setSheet({ form: true })}>Add commitment</Button>}>Add rent, family support, subscriptions, EMIs or your salary. Each date appears here until you mark it paid.</Empty>
            ) : (
              <div className="grid grid-cols-1 gap-x-12 gap-y-12 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="space-y-10">
                  {payday ? <BillsTimeline position={position} steps={steps()} /> : <>
                  {late.length === 0 && <p className="flex items-center gap-2 font-semibold text-brand"><CircleCheck className="size-5" aria-hidden="true" />Nothing is overdue.</p>}
                  {late.length > 0 && <Section title={<span className="flex items-center gap-2 text-danger"><CircleAlert className="size-5" aria-hidden="true" />Overdue</span>} aside={<Money paise={owed(late)} className="font-bold text-danger" />}><ul className="stagger divide-y">{groupLate(late).map(lateGroup)}</ul></Section>}
                  </>}
                  {group(payday ? 'After payday' : 'Coming up', later)}
                  {income.length > 0 && <Section title="Expected income" aside={<span className="text-sm text-muted">Not counted until received</span>}><ul className="divide-y">{income.map(o => row(o))}</ul></Section>}
                  {(more > 0 || all) && <Button look="secondary" onClick={() => setAll(!all)}>{all ? 'Show the next 5 weeks only' : `Show ${more} later ${more === 1 ? 'date' : 'dates'}`}</Button>}
                </div>
                <div className="space-y-10">
                  <Section title="Commitments">{active.length ? <ul className="divide-y">{active.map(commitmentRow)}</ul> : <p className="py-6 text-muted">Nothing repeats yet.</p>}</Section>
                  {stopped.length > 0 && <Section title="Stopped"><ul className="divide-y">{stopped.map(commitmentRow)}</ul></Section>}
                </div>
              </div>
            )}
            {sheet?.form && <CommitmentForm commitment={sheet.commitment} onClose={close} />}
            {sheet?.pay && <PaySheet occurrence={sheet.pay} onClose={close} />}
            {sheet?.adjust && <AdjustSheet occurrence={sheet.adjust} onClose={close} />}
            {viewed && <CommitmentSheet commitment={viewed} occurrences={occurrences.filter(o => o.commitmentId === viewed.id)} onClose={close} onEdit={() => setSheet({ form: true, commitment: viewed })} />}
          </>
        )
      }}</Loaded>
    </Page>
  )
}
