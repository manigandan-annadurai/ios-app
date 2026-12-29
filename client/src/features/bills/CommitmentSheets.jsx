import { CircleAlert, CircleCheck, Pencil, Trash2, Unlink } from 'lucide-react'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button, IconButton } from '../../components/Button.jsx'
import { ErrorText, FormError, MoneyField, SelectField, TextField } from '../../components/Field.jsx'
import { Money } from '../../components/Money.jsx'
import { ConfirmDialog, Sheet } from '../../components/Sheet.jsx'
import { Badge } from '../../components/Status.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { formatDate, formatFullDate, formatMonth, monthOf, shiftMonth } from '../../lib/dates.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { rupees, toInput } from '../../lib/money.js'
import { useNames } from '../../lib/queries.js'
import { useToday } from '../../lib/session.jsx'
import { DAYS } from '../onboarding/OnboardingPage.jsx'
import { accountOptions } from '../transactions/labels.js'

export const KINDS = { rent: 'Rent', emi: 'EMI', subscription: 'Subscription', family: 'Family', salary: 'Salary', other: 'Other bill' }
export const EVERY = { 1: 'Every month', 3: 'Every 3 months', 6: 'Every 6 months', 12: 'Every year' }
const GUESS = { rent: 'Rent & home', emi: 'EMI & loans', subscription: 'Entertainment', family: 'Family', salary: 'Salary', other: 'Utilities' }
const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(60), kind: z.string(), amountPaise: rupees(), categoryId: z.string().min(1, 'Choose a category.'), accountId: z.string().min(1, 'Choose an account.'),
  dayOfMonth: z.number(), firstMonth: z.string(), intervalMonths: z.number(), instalments: z.string().transform(v => v.trim() === '' ? null : Number(v)).pipe(z.number('Use a whole number.').int('Use a whole number.').min(1, 'Enter at least 1.').max(600, 'Use up to 600.').nullable()), note: z.string().max(300)
}).superRefine((v, ctx) => { if (v.kind === 'emi' && !v.instalments) ctx.addIssue({ code: 'custom', path: ['instalments'], message: 'Enter how many instalments remain from the first month.' }) })

export function CommitmentForm({ commitment: c, onClose }) {
  const toast = useToast()
  const today = useToday()
  const names = useNames()
  const now = monthOf(today)
  const active = names.accounts.filter(a => !a.archived)
  const guess = kind => names.categories.find(x => x.name === GUESS[kind] && !x.archived)?.id ?? ''
  const form = useApiForm({
    schema,
    defaultValues: {
      name: c?.name ?? '', kind: c?.kind ?? 'rent', amountPaise: toInput(c?.amountPaise), categoryId: c?.categoryId ?? guess('rent'), accountId: c?.accountId ?? active.find(a => a.type !== 'credit')?.id ?? active[0]?.id ?? '',
      dayOfMonth: c?.dayOfMonth ?? 5, firstMonth: c?.firstMonth ?? now, intervalMonths: c?.intervalMonths ?? 1, instalments: c?.instalments ? String(c.instalments) : '', note: c?.note ?? ''
    },
    save: (input, key) => c ? api.put(`/commitments/${c.id}`, input) : api.post('/commitments', input, key), onDone: () => { toast(c ? 'Commitment updated' : 'Commitment added'); onClose() }
  })
  const kind = useWatch({ control: form.control, name: 'kind' })
  const salary = kind === 'salary'
  const months = [...new Set([c?.firstMonth, ...Array.from({ length: 19 }, (_, i) => shiftMonth(now, i - 6))])].filter(Boolean).sort()
  const kindField = form.register('kind')
  return (
    <Sheet title={c ? 'Edit commitment' : 'Add commitment'} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=name]" footer={<Button type="submit" className="flex-1" pending={form.pending}>{c ? 'Save changes' : 'Add commitment'}</Button>}>
      <div className="space-y-5">
        <FormError form={form} />
        <TextField form={form} name="name" label="Name" placeholder="Apartment rent" />
        <div className="grid gap-5 sm:grid-cols-2">
          <div><label htmlFor="commitment-kind" className="mb-1.5 block text-sm font-semibold">Kind</label><select id="commitment-kind" {...kindField} className="control" onChange={e => { kindField.onChange(e); form.setValue('categoryId', guess(e.target.value)); if (e.target.value === 'salary' && active.find(a => a.id === form.getValues('accountId'))?.type === 'credit') form.setValue('accountId', active.find(a => a.type !== 'credit')?.id ?? '') }}>{Object.entries(KINDS).filter(([k]) => !c?.hasPayments || (k === 'salary') === (c.kind === 'salary')).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <MoneyField form={form} name="amountPaise" label={kind === 'emi' ? 'Instalment' : 'Amount'} />
          <SelectField form={form} name="dayOfMonth" number label={salary ? 'Paid on' : 'Due on'} options={DAYS} />
          <SelectField form={form} name="intervalMonths" number label="Repeats" options={Object.entries(EVERY).map(([value, label]) => ({ value, label }))} disabled={c?.hasPayments} />
        </div>
        <SelectField form={form} name="firstMonth" label="First month" options={months.map(m => ({ value: m, label: formatMonth(m) }))} disabled={c?.hasPayments} hint={c?.hasPayments ? 'Fixed, because payments are linked to this schedule.' : 'Dates before today will show as overdue until you mark them paid.'} />
        <TextField form={form} name="instalments" label="Number of instalments" optional={kind !== 'emi'} inputProps={{ inputMode: 'numeric' }} hint={kind === 'emi' ? 'Counted from the first month above. Interest is never estimated.' : 'Leave empty if it has no end.'} />
        <SelectField form={form} name="accountId" label={salary ? 'Received in' : 'Usually paid from'} options={accountOptions(active.filter(a => !salary || a.type !== 'credit'))} hint={salary ? undefined : 'If you choose a credit card, it is counted through the card statement.'} />
        <SelectField form={form} name="categoryId" label="Category" placeholder="Choose a category" options={names.categories.filter(x => x.kind === (salary ? 'income' : 'expense') && (!x.archived || x.id === c?.categoryId)).map(x => ({ value: x.id, label: x.name }))} />
        <TextField form={form} name="note" label="Note" optional />
      </div>
    </Sheet>
  )
}
export const OccurrenceStatus = ({ status }) => status === 'paid' ? <Badge tone="good" icon={CircleCheck}>Paid</Badge> : status === 'overdue' ? <Badge tone="bad" icon={CircleAlert}>Overdue</Badge> : <Badge tone={status === 'partial' ? 'warn' : 'neutral'}>{{ partial: 'Part paid', skipped: 'Skipped', due: 'Upcoming' }[status]}</Badge>

export function CommitmentSheet({ commitment: c, occurrences, onClose, onEdit }) {
  const toast = useToast()
  const names = useNames()
  const [confirming, setConfirming] = useState(null)
  const unlink = useSave({ save: ({ o, p }) => api.delete(`/occurrences/${o.id}/payments/${p.id}`), onDone: () => toast('Payment unlinked. The transaction is still there.') })
  const restore = useSave({ save: o => api.patch(`/occurrences/${o.id}`, { skipped: false }), onDone: () => toast('Restored') })
  const end = useSave({ save: () => confirming === 'stop' ? api.post(`/commitments/${c.id}/stop`) : api.delete(`/commitments/${c.id}`), onDone: () => { toast(confirming === 'stop' ? 'Commitment stopped' : 'Commitment deleted'); onClose() } })
  return (
    <>
      <Sheet title={c.name} onClose={onClose} footer={<>{!c.stoppedOn && <Button look="secondary" className="flex-1" onClick={() => setConfirming('stop')}>Stop</Button>}{!c.hasPayments && <Button look="danger" className="flex-1" icon={Trash2} onClick={() => setConfirming('delete')}>Delete</Button>}{!c.stoppedOn && <Button icon={Pencil} className="flex-1" onClick={onEdit}>Edit</Button>}</>}>
        <p className="text-muted">{KINDS[c.kind]}, <Money paise={c.amountPaise} className="font-semibold text-ink" /> {EVERY[c.intervalMonths].toLowerCase()}, {names.account(c.accountId)?.name}.{c.stoppedOn && ` Stopped on ${formatFullDate(c.stoppedOn)}.`}</p>
        {c.progress && <p className="mt-2">{c.progress.paid} of {c.progress.total} instalments paid. {c.progress.remaining} left, <Money paise={c.progress.remainingPaise} className="font-semibold" /> in scheduled payments.</p>}
        {c.note && <p className="mt-2 text-muted">{c.note}</p>}
        <ErrorText>{unlink.error?.message ?? restore.error?.message}</ErrorText>
        <h3 className="mt-6 border-b pb-2 font-bold">Dates</h3>
        <ul className="divide-y">{occurrences.toReversed().map(o => (
          <li key={o.id} className="py-3">
            <div className="flex items-center gap-3"><span className="flex-1 font-semibold">{formatFullDate(o.dueDate)}{o.instalments && <span className="block text-sm font-normal text-muted">Instalment {o.number} of {o.instalments}</span>}</span><OccurrenceStatus status={o.status} /><Money paise={o.amountPaise} className="font-semibold" /></div>
            {o.payments.map(p => <div key={p.id} className="mt-1 flex items-center gap-2 text-sm text-muted"><span className="flex-1"><Money paise={p.amountPaise} /> on {formatDate(p.localDate)}, {names.account(p.accountId)?.name}</span><IconButton label={`Unlink payment of ${formatDate(p.localDate)}`} icon={Unlink} disabled={unlink.isPending} onClick={() => unlink.mutate({ o, p })} /></div>)}
            {o.status === 'skipped' && <Button look="quiet" size="sm" className="mt-1 -ml-3" pending={restore.isPending} onClick={() => restore.mutate(o)}>Restore</Button>}
          </li>
        ))}</ul>
      </Sheet>
      {confirming && <ConfirmDialog title={confirming === 'stop' ? `Stop ${c.name}?` : `Delete ${c.name}?`} action={confirming === 'stop' ? 'Stop' : 'Delete'} onClose={() => { setConfirming(null); end.reset() }} onConfirm={() => end.mutate()} pending={end.isPending} error={end.error}>{confirming === 'stop' ? 'Upcoming dates are removed. Paid and overdue ones stay. A stopped commitment cannot be restarted.' : 'The schedule and all its dates are removed. This cannot be undone.'}</ConfirmDialog>}
    </>
  )
}
