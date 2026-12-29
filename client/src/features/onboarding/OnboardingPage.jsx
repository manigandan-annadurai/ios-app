import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { personName } from '../greeting/Greeting.jsx'
import { BrandMark } from '../../components/BrandMark.jsx'
import { Button, IconButton } from '../../components/Button.jsx'
import { ErrorText, MoneyField, SelectField, TextField } from '../../components/Field.jsx'
import { brand } from '../../config/brand.js'
import { api } from '../../lib/api.js'
import { ordinal } from '../../lib/dates.js'
import { rupees } from '../../lib/money.js'
import { hasName } from '../../lib/person.js'
import { useSession } from '../../lib/session.jsx'
import { OnboardingExtra } from './OnboardingExtra.jsx'

export const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: i === 30 ? '31st or last day' : ordinal(i + 1) }))
const TYPES = [{ value: 'savings', label: 'Savings account' }, { value: 'cash', label: 'Cash' }, { value: 'credit', label: 'Credit card' }]
const KINDS = [{ value: 'rent', label: 'Rent' }, { value: 'family', label: 'Family' }, { value: 'subscription', label: 'Subscription' }, { value: 'other', label: 'Other' }]
const name = z.string().trim().min(1, 'Enter a name.').max(60)
const schema = z.object({
  person: personName,
  paydayDay: z.number().nullable(),
  accounts: z.array(z.object({ name, type: z.enum(['savings', 'cash', 'credit']), openingPaise: rupees({ min: 0, message: 'Enter the balance. Use 0 if it is empty.' }), creditLimitPaise: rupees({ optional: true }) })
    .transform((a, ctx) => {
      if (a.type !== 'credit') return { ...a, creditLimitPaise: null }
      if (!a.creditLimitPaise) ctx.addIssue({ code: 'custom', path: ['creditLimitPaise'], message: 'Enter the credit limit.' })
      return a
    })).min(1),
  commitments: z.array(z.object({ name, kind: z.enum(['rent', 'family', 'subscription', 'other']), amountPaise: rupees(), dayOfMonth: z.number(), accountIndex: z.number() }))
})
// Only asked when sign-up did not already ask, as in the phone app.
const NAME = { key: 'person', title: 'What should we call you?', text: 'Your name is only used to greet you.' }
const STEPS = [
  { key: 'paydayDay', title: 'When do you get paid?', text: 'Everything due before your next payday is set aside first.' },
  { key: 'accounts', title: 'What do you have today?', text: 'Enter balances as they stand now. Transactions you log from here on will move them.' },
  { key: 'commitments', title: 'What goes out every month?', text: 'Rent, family support or subscriptions. You can skip this and add them later.' }
]
export function OnboardingPage() {
  const { user, setUser } = useSession()
  const [steps] = useState(() => hasName(user) ? STEPS : [NAME, ...STEPS])
  const [step, setStep] = useState(0)
  const [back, setBack] = useState(false)
  const last = step === steps.length - 1
  const { key, title, text } = steps[step]
  const heading = useRef(null)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { person: hasName(user) ? user.name : '', paydayDay: 1, accounts: [{ name: 'Savings account', type: 'savings', openingPaise: '', creditLimitPaise: '' }], commitments: [] }
  })
  form.errors = form.formState.errors
  const accounts = useFieldArray({ control: form.control, name: 'accounts' })
  const commitments = useFieldArray({ control: form.control, name: 'commitments' })
  const save = useMutation({ mutationFn: ({ person: _saved, ...input }) => api.post('/onboarding', input), onSuccess: setUser })
  const saveName = useMutation({ mutationFn: name => api.patch('/me', { name }), onSuccess: setUser })
  const go = next => { setBack(next < step); setStep(next) }
  const rows = form.watch('accounts')
  useEffect(() => { document.title = `Set up · ${brand.name}` }, [])
  const moved = useRef(false)
  useEffect(() => { if (moved.current) heading.current?.focus(); moved.current = true }, [step])
  const removeAccount = i => {
    form.getValues('commitments').forEach((c, n) => { if (c.accountIndex >= i) form.setValue(`commitments.${n}.accountIndex`, Math.max(0, c.accountIndex - 1)) })
    accounts.remove(i)
  }
  const submit = async e => {
    e.preventDefault()
    if (saveName.isPending) return
    if (!last) {
      if (!await form.trigger(key, { shouldFocus: true })) return
      // Saved at once, so it is kept even if setup is finished later.
      if (key === 'person') try { await saveName.mutateAsync(form.getValues('person').trim()) } catch { return }
      return go(step + 1)
    }
    form.handleSubmit(input => save.mutate(input))()
  }
  const card = 'relative grid gap-4 border-t py-6 sm:grid-cols-2'
  return (
    <main className="mx-auto max-w-[640px] overflow-x-clip px-5 py-8 md:py-14">
      <BrandMark />
      <form noValidate onSubmit={submit} className="mt-10">
        <div className="mb-6 flex gap-1.5" aria-hidden="true">{steps.map((s, i) => <span key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-sunken"><span className={`block h-full origin-left rounded-full bg-brand transition-transform duration-500 ${i <= step ? '' : 'scale-x-0'}`} /></span>)}</div>
        <div key={key} className={back ? 'step-back' : 'step-next'}>
        <p className="text-sm font-semibold text-muted">Step {step + 1} of {steps.length}</p>
        <h1 ref={heading} tabIndex={-1} className="mt-1 text-[28px] leading-tight font-bold tracking-tight outline-none md:text-[32px]">{title}</h1>
        <p className="mt-2 max-w-[60ch] text-muted">{text}</p>
        <div className="mt-8">
          {key === 'person' && <TextField form={form} name="person" label="Your name" autoComplete="given-name" className="max-w-xs" />}
          {key === 'paydayDay' && <SelectField form={form} name="paydayDay" number label="Payday" className="max-w-xs" hint="In shorter months this moves to the last day." options={[...DAYS, { value: '', label: 'No fixed payday' }]} />}
          {key === 'accounts' && <>
            {accounts.fields.map((field, i) => {
              const credit = rows[i]?.type === 'credit'
              return (
                <fieldset key={field.id} className={card}>
                  <legend className="sr-only">Account {i + 1}</legend>
                  <TextField form={form} name={`accounts.${i}.name`} label="Account name" />
                  <SelectField form={form} name={`accounts.${i}.type`} label="Type" options={TYPES} />
                  <MoneyField form={form} name={`accounts.${i}.openingPaise`} label={credit ? 'Amount you owe now' : 'Balance today'} />
                  {credit && <MoneyField form={form} name={`accounts.${i}.creditLimitPaise`} label="Credit limit" />}
                  {accounts.fields.length > 1 && <Button look="quiet" size="sm" icon={Trash2} className="justify-self-start" onClick={() => removeAccount(i)}>Remove account</Button>}
                </fieldset>
              )
            })}
            <Button look="secondary" icon={Plus} onClick={() => accounts.append({ name: '', type: 'credit', openingPaise: '', creditLimitPaise: '' })}>Add another account</Button>
          </>}
          {key === 'commitments' && <>
            {commitments.fields.map((field, i) => (
              <fieldset key={field.id} className={card}>
                <legend className="sr-only">Commitment {i + 1}</legend>
                <TextField form={form} name={`commitments.${i}.name`} label="Name" placeholder="Apartment rent" />
                <SelectField form={form} name={`commitments.${i}.kind`} label="Kind" options={KINDS} />
                <MoneyField form={form} name={`commitments.${i}.amountPaise`} label="Amount each month" />
                <SelectField form={form} name={`commitments.${i}.dayOfMonth`} number label="Due on" options={DAYS} />
                <SelectField form={form} name={`commitments.${i}.accountIndex`} number label="Paid from" options={rows.map((a, value) => ({ value, label: a.name || `Account ${value + 1}` }))} />
                <IconButton label="Remove commitment" icon={Trash2} className="self-end justify-self-end" onClick={() => commitments.remove(i)} />
              </fieldset>
            ))}
            <Button look="secondary" icon={Plus} onClick={() => commitments.append({ name: '', kind: 'rent', amountPaise: '', dayOfMonth: 5, accountIndex: 0 })}>Add a commitment</Button>
          </>}
        </div>
        </div>
        {(save.error ?? saveName.error) && <div role="alert" className="mt-6"><ErrorText>{(save.error ?? saveName.error).message}</ErrorText></div>}
        <div className="mt-10 flex gap-3 border-t pt-5">
          {step > 0 && <Button look="secondary" icon={ArrowLeft} onClick={() => go(step - 1)}>Back</Button>}
          <Button type="submit" className="ml-auto min-w-32" pending={save.isPending || saveName.isPending}>{!last ? 'Continue' : commitments.fields.length ? 'Finish setup' : 'Finish without commitments'}</Button>
        </div>
      </form>
      {key === 'person' && <OnboardingExtra />}
    </main>
  )
}
