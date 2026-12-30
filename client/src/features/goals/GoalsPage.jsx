import { CircleCheck, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { Button } from '../../components/Button.jsx'
import { FormError, MoneyField, SelectField, TextField } from '../../components/Field.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, PageAction } from '../../components/Page.jsx'
import { ConfirmDialog, Sheet } from '../../components/Sheet.jsx'
import { Badge, Empty, Loaded } from '../../components/Status.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { formatFullDate } from '../../lib/dates.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { rupees, toInput } from '../../lib/money.js'
import { useApi, useNames } from '../../lib/queries.js'
import { useMoney, useToday } from '../../lib/session.jsx'
import { goalColour, PictureFields } from './GoalPicture.jsx'
import { GoalRing } from './GoalRing.jsx'

const goalSchema = z.object({ name: z.string().trim().min(1, 'Enter a name.').max(60), targetPaise: rupees(), targetDate: z.string().transform(v => v || null), note: z.string().max(300), picture: z.string(), colour: z.number() })
// place is where the goal stands in the list, which picks its first colour.
export function GoalForm({ goal, place = 0, targetPaise, onClose }) {
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const form = useApiForm({
    schema: goalSchema, defaultValues: { name: goal?.name ?? '', targetPaise: toInput(goal?.targetPaise ?? targetPaise), targetDate: goal?.targetDate ?? '', note: goal?.note ?? '', picture: goal?.picture ?? 'target', colour: goalColour(goal, place) },
    save: (input, key) => goal ? api.put(`/goals/${goal.id}`, input) : api.post('/goals', input, key), onDone: () => { toast(goal ? 'Goal updated' : 'Goal added'); onClose() }
  })
  const remove = useSave({ save: () => api.delete(`/goals/${goal.id}`), onDone: () => { toast('Goal deleted'); onClose() } })
  return (
    <>
      <Sheet title={goal ? 'Edit goal' : 'Add goal'} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=name]" footer={<>{goal && <Button look="danger" icon={Trash2} onClick={() => setConfirming(true)}>Delete</Button>}<Button type="submit" className="flex-1" pending={form.pending}>{goal ? 'Save changes' : 'Add goal'}</Button></>}>
        <div className="space-y-5"><FormError form={form} /><TextField form={form} name="name" label="Goal name" placeholder="Emergency fund" /><MoneyField form={form} name="targetPaise" label="Target amount" /><PictureFields form={form} /><TextField form={form} name="targetDate" type="date" label="Target date" optional hint="Used to work out what to save each month." /><TextField form={form} name="note" label="Note" optional /></div>
      </Sheet>
      {confirming && <ConfirmDialog title={`Delete ${goal.name}?`} onClose={() => { setConfirming(false); remove.reset() }} onConfirm={() => remove.mutate()} pending={remove.isPending} error={remove.error}>{goal.savedPaise > 0 && <><Money paise={goal.savedPaise} /> stops being reserved and stays in your accounts. </>}The goal history is removed and cannot be brought back.</ConfirmDialog>}
    </>
  )
}
const entrySchema = z.object({ amountPaise: rupees(), accountId: z.string().min(1, 'Choose an account.'), date: z.string().min(1, 'Choose a date.'), note: z.string().max(200) })
function EntryForm({ goal, kind, onClose }) {
  const toast = useToast()
  const today = useToday()
  const { money } = useMoney()
  const names = useNames()
  const adding = kind === 'contribution'
  const choices = adding ? names.accounts.filter(a => a.type !== 'credit' && !a.archived).map(a => ({ value: a.id, label: `${a.name}, ${money(Math.max(0, a.freePaise))} not reserved` }))
    : goal.holdings.map(h => ({ value: h.accountId, label: `${names.account(h.accountId)?.name}, ${money(h.amountPaise)} held` }))
  const form = useApiForm({
    schema: entrySchema, defaultValues: { amountPaise: '', accountId: goal.holdings[0]?.accountId ?? choices[0]?.value ?? '', date: today, note: '' },
    save: (input, key) => api.post(`/goals/${goal.id}/entries`, { ...input, kind }, key),
    onDone: (_, input) => {
      const reached = adding && goal.savedPaise < goal.targetPaise && goal.savedPaise + input.amountPaise >= goal.targetPaise
      if (reached) toast(`Money reserved. ${goal.name} is complete.`, 'ok', { tone: 'in', title: `${goal.name} is complete`, amountPaise: goal.targetPaise, burst: true })
      else toast(adding ? 'Money reserved' : 'Money released')
      onClose()
    }
  })
  return (
    <Sheet title={adding ? `Reserve for ${goal.name}` : `Withdraw from ${goal.name}`} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=amountPaise]" footer={<Button type="submit" className="flex-1" pending={form.pending}>{adding ? 'Reserve money' : 'Withdraw'}</Button>}>
      <div className="space-y-5">
        <p className="text-muted">{adding ? 'This sets aside money you already hold. It stays in the account and is no longer counted as free.' : 'This frees the money in the same account. Log an expense separately if you spend it.'}</p>
        <FormError form={form} /><MoneyField form={form} name="amountPaise" label="Amount" /><SelectField form={form} name="accountId" label="Held in" placeholder={choices.length ? undefined : 'No account available'} options={choices} />
        <TextField form={form} name="date" type="date" label="Date" inputProps={{ max: today }} /><TextField form={form} name="note" label="Note" optional />
      </div>
    </Sheet>
  )
}
function Plan({ goal: g }) {
  const { plan } = g
  if (plan.status === 'reached') return <Badge tone="good" icon={CircleCheck}>Target reached</Badge>
  if (plan.status === 'no_date') return <><Money paise={plan.remainingPaise} className="font-semibold" /> to go. Add a date to see a monthly amount.</>
  if (plan.status === 'past_due') return <><Badge tone="warn">Date passed</Badge> <Money paise={plan.remainingPaise} className="font-semibold" /> was left on {formatFullDate(g.targetDate)}. Choose a new date.</>
  return <>Save <Money paise={plan.monthlyPaise} className="font-semibold" /> a month to finish by {formatFullDate(g.targetDate)}. That is <Money paise={plan.remainingPaise} /> across {plan.monthsLeft} {plan.monthsLeft === 1 ? 'month' : 'months'}.</>
}
export function GoalsPage() {
  const query = useApi('/goals')
  const names = useNames()
  const [sheet, setSheet] = useState(null)
  const close = () => setSheet(null)
  return (
    <Page title="Goals" line={query.data && (query.data.length ? <><Money paise={query.data.reduce((n, g) => n + g.savedPaise, 0)} /> reserved</> : 'No goals yet')} actions={<PageAction icon={Plus} short="Add" onClick={() => setSheet({ form: true })}>Add goal</PageAction>}>
      <Loaded query={query}>{goals => goals.length === 0 ? (
        <Empty icon={Target} title="No goals yet" action={<Button onClick={() => setSheet({ form: true })}>Add goal</Button>}>Reserve money for an emergency fund, a gold purchase or a trip. It stays in your account and stops counting as free.</Empty>
      ) : <>
        <p className="text-sm text-muted">Reserved across all goals</p>
        <p className="text-[36px] leading-tight font-bold tracking-tight"><Money paise={goals.reduce((n, g) => n + g.savedPaise, 0)} /></p>
        <ul className="stagger mt-6 divide-y border-t">{goals.map((g, i) => (
          <li key={g.id} className="grid gap-x-10 gap-y-5 py-7 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 gap-4 sm:gap-6">
              <GoalRing value={g.savedPaise} max={g.targetPaise} label={`${g.name} progress`} picture={g.picture} colour={`var(--chart-${goalColour(g, i)})`} />
              <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2 className="text-lg font-bold tracking-tight">{g.name}</h2><p><Money paise={g.savedPaise} className="text-lg font-bold" /> <span className="text-muted">of <Money paise={g.targetPaise} /></span></p></div>
              <p className="mt-2"><strong>{Math.floor(Math.min(1, g.savedPaise / g.targetPaise) * 100)}% saved.</strong> <Plan goal={g} /></p>
              {g.holdings.length > 0 && <p className="mt-1 text-muted">Held in {g.holdings.map((h, i) => <span key={h.accountId}>{i > 0 && ', '}{names.account(h.accountId)?.name} (<Money paise={h.amountPaise} />)</span>)}.</p>}
              {g.note && <p className="mt-1 text-muted">{g.note}</p>}
              {g.entries.length > 0 && <details className="mt-3"><summary className="inline-flex min-h-9 items-center text-sm font-semibold text-brand">History ({g.entries.length})</summary><ul className="mt-1 divide-y border-t">{g.entries.map(e => <li key={e.id} className="flex justify-between gap-4 py-2.5"><span>{e.kind === 'contribution' ? 'Reserved' : 'Withdrawn'}<span className="block text-sm text-muted">{formatFullDate(e.date)}, {names.account(e.accountId)?.name}{e.note && `, ${e.note}`}</span></span><Money paise={e.kind === 'contribution' ? e.amountPaise : -e.amountPaise} plus className="font-semibold" /></li>)}</ul></details>}
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-2"><Button look="secondary" aria-label={`Reserve money for ${g.name}`} onClick={() => setSheet({ goal: g, kind: 'contribution' })}>Reserve</Button><Button look="secondary" aria-label={`Withdraw from ${g.name}`} disabled={!g.savedPaise} onClick={() => setSheet({ goal: g, kind: 'withdrawal' })}>Withdraw</Button><Button look="quiet" icon={Pencil} aria-label={`Edit ${g.name}`} onClick={() => setSheet({ form: true, goal: g, place: i })}>Edit</Button></div>
          </li>
        ))}</ul>
      </>}</Loaded>
      {sheet?.form && <GoalForm goal={sheet.goal} place={sheet.place ?? query.data?.length} onClose={close} />}
      {sheet?.kind && <EntryForm goal={sheet.goal} kind={sheet.kind} onClose={close} />}
    </Page>
  )
}
