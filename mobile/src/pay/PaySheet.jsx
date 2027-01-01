import { Landmark } from 'lucide-react'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@app/components/Button.jsx'
import { FormError } from '@app/components/Field.jsx'
import { Sheet } from '@app/components/Sheet.jsx'
import { Loaded } from '@app/components/Status.jsx'
import { AmountField } from '@app/features/transactions/AmountField.jsx'
import { CategoryField } from '@app/features/transactions/CategoryField.jsx'
import { useApiForm } from '@app/lib/form.js'
import { rupees, toInput } from '@app/lib/money.js'
import { useAccounts, useApi, useCategories } from '@app/lib/queries.js'
import { useMoney, useToday } from '@app/lib/session.jsx'
import { shopKey } from '@app/lib/shops.js'
import { findOption, PaidFrom, payingAccounts, payOptions } from './PaidFrom.jsx'
import { InsideSteps } from './InsideSteps.jsx'
import { startPayment } from './start.js'
import { payQuery } from './upi.js'

const schema = z.object({ amountPaise: rupees(), categoryId: z.string().min(1, 'Choose a category.'), from: z.string() })

export function PaySheet(props) {
  const accounts = useAccounts()
  const categories = useCategories()
  const defaults = useApi('/transactions/defaults')
  const failed = [accounts, categories, defaults].find(q => q.isError && !q.data)
  const usable = accounts.data && payingAccounts(accounts.data)
  if (!usable || !categories.data || !defaults.data) return <Sheet title="Pay" onClose={props.onClose}><Loaded query={failed ?? { data: undefined }}>{() => null}</Loaded></Sheet>
  if (!usable.length) return <Sheet title="Pay" onClose={props.onClose}><p>Add a bank account or card first, so the payment can be recorded against it.</p></Sheet>
  return <PayForm {...props} accounts={usable} categories={categories.data.filter(c => c.kind === 'expense' && !c.archived)} recent={defaults.data} />
}
// Google Pay cannot be told which bank to use, so the last thing seen before it opens is what to choose there.
function Reminder({ option, amountPaise, merchant }) {
  const { money } = useMoney()
  const steps = ['Google Pay opens with the amount filled in.', <>If it shows another account, change it to <b>{option.name}</b> there.</>, 'Check the name, then enter your UPI PIN.']
  return (
    <div className="pt-2">
      <div className="text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-soft text-brand"><Landmark className="size-[30px]" strokeWidth={1.8} aria-hidden="true" /></span>
        <p className="mt-3.5 text-[28px] leading-tight font-bold tracking-tight break-words">{option.name}</p>
        {option.upiId && <p className="mt-0.5 text-[17px] font-semibold break-all">{option.upiId}</p>}
        <p className="mt-3 text-sm break-words text-muted">Paying {money(amountPaise)} to {merchant}</p>
      </div>
      <ol className="mt-6 divide-y border-y">{steps.map((s, i) => <li key={i} className="flex gap-3 py-3"><span className="w-3.5 shrink-0 font-bold text-brand" aria-hidden="true">{i + 1}</span><span>{s}</span></li>)}</ol>
    </div>
  )
}
function PayForm({ payee, onClose, accounts, categories, recent }) {
  const today = useToday()
  const [keypad, setKeypad] = useState(true)
  const merchant = payee.name || payee.upiId.slice(0, 80)
  const shop = recent.shops.find(s => s.key === shopKey(merchant))
  const options = payOptions(accounts)
  const lastHere = findOption(options, shop)
  const [review, setReview] = useState(null)
  const pick = value => { const { accountId, upiId } = options.find(o => o.value === value); return { accountId, upiId } }
  const form = useApiForm({
    schema, defaultValues: { amountPaise: toInput(payee.amountPaise), categoryId: categories.some(c => c.id === shop?.categoryId) ? shop.categoryId : '', from: (lastHere ?? findOption(options, recent) ?? options[0]).value },
    save: ({ from, ...input }, key) => startPayment({ inside: review?.inside, upiId: payee.upiId, query: payQuery(payee, input.amountPaise), key, entry: { type: 'expense', ...input, ...pick(from), merchant, method: 'upi', date: today } }),
    onDone: onClose
  })
  const from = useWatch({ control: form.control, name: 'from' })
  const choice = options.length > 1
  const chosen = review && options.find(o => o.value === review.from)
  if (review?.inside) return (
    <Sheet title="Pay inside Google Pay" onClose={onClose} dirty footer={<><Button look="secondary" onClick={() => setReview(null)}>Back</Button><Button className="flex-1" pending={form.pending} onClick={form.submit}>Copy and open</Button></>}>
      <FormError form={form} />
      <InsideSteps upiId={payee.upiId} amountPaise={review.amountPaise} to={merchant} from={chosen.upiId ? `${chosen.name}, ${chosen.upiId}` : chosen.name} />
    </Sheet>
  )
  if (review) return (
    <Sheet title="Choose in Google Pay" onClose={onClose} dirty footer={<><Button look="secondary" onClick={() => setReview(null)}>Back</Button><Button className="flex-1" pending={form.pending} onClick={form.submit}>Open Google Pay</Button></>}>
      <FormError form={form} />
      <Reminder option={chosen} amountPaise={review.amountPaise} merchant={merchant} />
    </Sheet>
  )
  return (
    <Sheet title="Pay" onClose={onClose} onSubmit={choice ? form.handleSubmit(setReview) : form.submit} dirty={form.dirty} initialFocus="[name=amountPaise]" footer={<div className="grid flex-1 gap-2"><Button type="submit" pending={form.pending}>{choice ? 'Continue' : 'Open Google Pay'}</Button><Button look="secondary" disabled={form.pending} onClick={form.handleSubmit(values => setReview({ ...values, inside: true }))}>Pay inside Google Pay</Button></div>}>
      <div className="space-y-5">
        <div>
          <p className="text-xl leading-tight font-bold tracking-tight break-words">{merchant}</p>
          {payee.name && <p className="mt-0.5 text-sm break-all text-muted">{payee.upiId}</p>}
          <p className="mt-2 text-sm text-muted">{payee.name ? 'This name comes from the code. ' : ''}Check the name Google Pay shows before you enter your UPI PIN.</p>
        </div>
        <AmountField form={form} id="pay-amount" tone="out" fixed={Boolean(payee.amountPaise)} keypad={keypad} onFocus={() => setKeypad(true)} />
        <FormError form={form} />
        <CategoryField form={form} categories={categories} recentIds={recent.categoryIds} />
        <div onFocus={() => setKeypad(false)}><PaidFrom options={options} value={from} onChange={v => form.setValue('from', v, { shouldDirty: true })} lastUsed={lastHere?.value} /></div>
      </div>
    </Sheet>
  )
}
