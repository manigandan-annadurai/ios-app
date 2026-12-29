import { useId, useState } from 'react'
import { z } from 'zod'
import { Button } from '../../components/Button.jsx'
import { ErrorText, FormError, MoneyField, Segmented, SelectField, TextField } from '../../components/Field.jsx'
import { Money } from '../../components/Money.jsx'
import { Sheet } from '../../components/Sheet.jsx'
import { Loaded } from '../../components/Status.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { formatDate, formatFullDate } from '../../lib/dates.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { rupees, toInput } from '../../lib/money.js'
import { useApi, useNames } from '../../lib/queries.js'
import { useToday } from '../../lib/session.jsx'
import { accountOptions, METHODS, options } from '../transactions/labels.js'

const schema = z.object({ amountPaise: rupees(), accountId: z.string().min(1, 'Choose an account.'), date: z.string().min(1, 'Choose a date.'), method: z.string() })
function NewPayment({ o, onDone, onClose, head }) {
  const names = useNames()
  const today = useToday()
  const form = useApiForm({
    schema, defaultValues: { amountPaise: toInput(o.remainingPaise), accountId: o.accountId, date: today, method: o.viaCard ? 'card' : 'upi' },
    save: (input, key) => api.post(`/occurrences/${o.id}/payments`, input, key), onDone
  })
  const accounts = names.accounts.filter(a => !a.archived && (!o.incoming || a.type !== 'credit'))
  return (
    <Sheet title={o.incoming ? `Mark ${o.name} received` : `Pay ${o.name}`} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=amountPaise]" footer={<Button type="submit" className="flex-1" pending={form.pending}>{o.incoming ? 'Save income' : 'Save payment'}</Button>}>
      {head}
      <div className="mt-5 space-y-5">
        <FormError form={form} />
        <MoneyField form={form} name="amountPaise" label="Amount" hint="Enter less to record a part payment." />
        <SelectField form={form} name="accountId" label={o.incoming ? 'Received in' : 'Paid from'} options={accountOptions(accounts)} />
        <SelectField form={form} name="method" label="Payment method" options={options(METHODS)} />
        <TextField form={form} name="date" type="date" label="Date" inputProps={{ max: today }} />
      </div>
    </Sheet>
  )
}
function LinkPayment({ o, onDone, onClose, head }) {
  const query = useApi(`/occurrences/${o.id}/candidates`)
  const names = useNames()
  const [picked, setPicked] = useState('')
  const save = useSave({ save: () => api.post(`/occurrences/${o.id}/payments`, { transactionId: picked }), onDone })
  return (
    <Sheet title={o.incoming ? `Mark ${o.name} received` : `Pay ${o.name}`} onClose={onClose} onSubmit={e => { e.preventDefault(); if (picked) save.mutate() }} footer={<Button type="submit" className="flex-1" disabled={!picked} pending={save.isPending}>Link transaction</Button>}>
      {head}
      <div className="mt-5">
        <ErrorText>{save.error?.message}</ErrorText>
        <Loaded query={query}>{rows => rows.length ? (
          <fieldset><legend className="mb-1 text-sm font-semibold">Choose what you already logged</legend>
            <div className="divide-y">{rows.map(t => (
              <label key={t.id} className="flex min-h-14 cursor-pointer items-center gap-3 py-2"><input type="radio" name="candidate" value={t.id} checked={picked === t.id} onChange={() => setPicked(t.id)} className="size-5 accent-brand" /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{t.merchant || names.category(t.categoryId)?.name}</span><span className="block text-sm text-muted">{formatDate(t.localDate)}, {names.account(t.accountId)?.name}</span></span><Money paise={t.amountPaise} className="font-semibold" /></label>
            ))}</div></fieldset>
        ) : <p className="py-4 text-muted">No unlinked transaction fits this bill. It needs to be no larger than what is still due.</p>}</Loaded>
      </div>
    </Sheet>
  )
}
export function PaySheet({ occurrence: o, onClose }) {
  const toast = useToast()
  const name = useId()
  const [mode, setMode] = useState('new')
  const Mode = mode === 'new' ? NewPayment : LinkPayment
  return <Mode key={mode} o={o} onClose={onClose} onDone={() => { toast(o.incoming ? 'Income recorded' : 'Payment recorded'); onClose() }} head={<>
    <p className="mb-4 text-muted">Due {formatFullDate(o.dueDate)}. <Money paise={o.remainingPaise} className="font-semibold text-ink" /> remains{o.paidPaise > 0 && <> of <Money paise={o.amountPaise} /></>}.</p>
    <Segmented legend="How to record it" name={name} value={mode} onChange={setMode} options={[{ value: 'new', label: 'New transaction' }, { value: 'link', label: 'Already logged' }]} />
  </>} />
}

const adjustSchema = z.object({ amountPaise: rupees() })
export function AdjustSheet({ occurrence: o, onClose }) {
  const toast = useToast()
  const done = text => () => { toast(text); onClose() }
  const form = useApiForm({ schema: adjustSchema, defaultValues: { amountPaise: toInput(o.amountPaise) }, save: input => api.patch(`/occurrences/${o.id}`, input), onDone: done('Amount updated for this date') })
  const skip = useSave({ save: () => api.patch(`/occurrences/${o.id}`, { skipped: true }), onDone: done('Skipped for this date') })
  return (
    <Sheet title={`Change ${o.name}`} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=amountPaise]" footer={<Button type="submit" className="flex-1" pending={form.pending}>Save amount</Button>}>
      <div className="space-y-5">
        <p className="text-muted">Only the one due {formatFullDate(o.dueDate)} changes. Other dates stay as scheduled.</p>
        <FormError form={form} />
        <MoneyField form={form} name="amountPaise" label="Amount this time" />
        <div className="border-t pt-5"><Button look="secondary" pending={skip.isPending} onClick={() => skip.mutate()}>Skip this one</Button><p className="mt-2 text-sm text-muted">A skipped date is not due and moves no money. You can restore it later.</p><ErrorText>{skip.error?.message}</ErrorText></div>
      </div>
    </Sheet>
  )
}
