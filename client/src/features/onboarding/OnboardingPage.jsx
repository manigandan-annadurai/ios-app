import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { BrandMark } from '../../components/BrandMark.jsx'
import { Button, IconButton } from '../../components/Button.jsx'
import { ErrorText, MoneyField, SelectField, TextField } from '../../components/Field.jsx'
import { brand } from '../../config/brand.js'
import { api } from '../../lib/api.js'
import { ordinal } from '../../lib/dates.js'
import { rupees } from '../../lib/money.js'
import { useSession } from '../../lib/session.jsx'

export const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: i === 30 ? '31st or last day' : ordinal(i + 1) }))
const TYPES = [{ value: 'savings', label: 'Savings account' }, { value: 'cash', label: 'Cash' }, { value: 'credit', label: 'Credit card' }]
const KINDS = [{ value: 'rent', label: 'Rent' }, { value: 'family', label: 'Family' }, { value: 'subscription', label: 'Subscription' }, { value: 'other', label: 'Other' }]
const name = z.string().trim().min(1, 'Enter a name.').max(60)
const schema = z.object({
  paydayDay: z.number().nullable(),
  accounts: z.array(z.object({ name, type: z.enum(['savings', 'cash', 'credit']), openingPaise: rupees({ min: 0, message: 'Enter the balance. Use 0 if it is empty.' }), creditLimitPaise: rupees({ optional: true }) })
    .transform((a, ctx) => {
      if (a.type !== 'credit') return { ...a, creditLimitPaise: null }
      if (!a.creditLimitPaise) ctx.addIssue({ code: 'custom', path: ['creditLimitPaise'], message: 'Enter the credit limit.' })
      return a
    })).min(1),
  commitments: z.array(z.object({ name, kind: z.enum(['rent', 'family', 'subscription', 'other']), amountPaise: rupees(), dayOfMonth: z.number(), accountIndex: z.number() }))
})
const STEPS = [
  { key: 'paydayDay', title: 'When do you get paid?', text: 'Everything due before your next payday is set aside first.' },
  { key: 'accounts', title: 'What do you have today?', text: 'Enter balances as they stand now. Transactions you log from here on will move them.' },
  { key: 'commitments', title: 'What goes out every month?', text: 'Rent, family support or subscriptions. You can skip this and add them later.' }
]
export function OnboardingPage() {
  const { setUser } = useSession()
  const [step, setStep] = useState(0)
  const heading = useRef(null)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { paydayDay: 1, accounts: [{ name: 'Savings account', type: 'savings', openingPaise: '', creditLimitPaise: '' }], commitments: [] }
  })
  form.errors = form.formState.errors
  const accounts = useFieldArray({ control: form.control, name: 'accounts' })
  const commitments = useFieldArray({ control: form.control, name: 'commitments' })
  const save = useMutation({ mutationFn: input => api.post('/onboarding', input), onSuccess: setUser })
  const rows = form.watch('accounts')
  useEffect(() => { document.title = `Set up · ${brand.name}` }, [])
  useEffect(() => { if (step) heading.current?.focus() }, [step])
  const removeAccount = i => {
    form.getValues('commitments').forEach((c, n) => { if (c.accountIndex >= i) form.setValue(`commitments.${n}.accountIndex`, Math.max(0, c.accountIndex - 1)) })
    accounts.remove(i)
  }
  const submit = async e => {
    e.preventDefault()
    if (step < 2) { if (await form.trigger(STEPS[step].key)) setStep(step + 1); return }
    form.handleSubmit(input => save.mutate(input))()
  }
  const card = 'relative grid gap-4 border-t py-6 sm:grid-cols-2'
  return (
    <main className="mx-auto max-w-[640px] px-5 py-8 md:py-14">
      <BrandMark />
      <form noValidate onSubmit={submit} className="mt-10">
        <p className="text-sm font-semibold text-muted">Step {step + 1} of 3</p>
        <h1 ref={heading} tabIndex={-1} className="mt-1 text-[28px] leading-tight font-bold tracking-tight outline-none md:text-[32px]">{STEPS[step].title}</h1>
        <p className="mt-2 max-w-[60ch] text-muted">{STEPS[step].text}</p>
        <div className="mt-8">
          {step === 0 && <SelectField form={form} name="paydayDay" number label="Payday" className="max-w-xs" hint="In shorter months this moves to the last day." options={[...DAYS, { value: '', label: 'No fixed payday' }]} />}
          {step === 1 && <>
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
          {step === 2 && <>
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
        {save.isError && <div role="alert" className="mt-6"><ErrorText>{save.error.message}</ErrorText></div>}
        <div className="mt-10 flex gap-3 border-t pt-5">
          {step > 0 && <Button look="secondary" icon={ArrowLeft} onClick={() => setStep(step - 1)}>Back</Button>}
          <Button type="submit" className="ml-auto min-w-32" pending={save.isPending}>{step < 2 ? 'Continue' : commitments.fields.length ? 'Finish setup' : 'Finish without commitments'}</Button>
        </div>
      </form>
    </main>
  )
}
