import { useState } from 'react'
import { z } from 'zod'
import { Button } from '@app/components/Button.jsx'
import { FormError, SelectField } from '@app/components/Field.jsx'
import { Sheet } from '@app/components/Sheet.jsx'
import { Loaded } from '@app/components/Status.jsx'
import { AmountField } from '@app/features/transactions/AmountField.jsx'
import { CategoryField } from '@app/features/transactions/CategoryField.jsx'
import { accountOptions } from '@app/features/transactions/labels.js'
import { useApiForm } from '@app/lib/form.js'
import { rupees, toInput } from '@app/lib/money.js'
import { useAccounts, useApi, useCategories } from '@app/lib/queries.js'
import { useToday } from '@app/lib/session.jsx'
import { shopKey } from '@app/lib/shops.js'
import { Ledgerly } from '../device/bridge.js'
import { payQuery } from './upi.js'

const schema = z.object({ amountPaise: rupees(), categoryId: z.string().min(1, 'Choose a category.'), accountId: z.string().min(1, 'Choose an account.') })

export function PaySheet(props) {
  const accounts = useAccounts()
  const categories = useCategories()
  const defaults = useApi('/transactions/defaults')
  const failed = [accounts, categories, defaults].find(q => q.isError && !q.data)
  const usable = accounts.data?.filter(a => !a.archived && a.type !== 'cash') // UPI cannot pay from cash
  if (!usable || !categories.data || !defaults.data) return <Sheet title="Pay" onClose={props.onClose}><Loaded query={failed ?? { data: undefined }}>{() => null}</Loaded></Sheet>
  if (!usable.length) return <Sheet title="Pay" onClose={props.onClose}><p>Add a bank account or card first, so the payment can be recorded against it.</p></Sheet>
  return <PayForm {...props} accounts={usable} categories={categories.data.filter(c => c.kind === 'expense' && !c.archived)} recent={defaults.data} />
}
function PayForm({ payee, onClose, accounts, categories, recent }) {
  const today = useToday()
  const [keypad, setKeypad] = useState(true)
  const merchant = payee.name || payee.upiId.slice(0, 80)
  const shop = recent.shops.find(s => s.key === shopKey(merchant))
  const account = [shop?.accountId, recent.accountId].find(id => accounts.some(a => a.id === id)) ?? accounts[0].id
  const form = useApiForm({
    schema, defaultValues: { amountPaise: toInput(payee.amountPaise), categoryId: categories.some(c => c.id === shop?.categoryId) ? shop.categoryId : '', accountId: account },
    // Kept on the phone until the person says how it ended, even if iOS closes this app meanwhile.
    save: (input, key) => Ledgerly.pay({
      query: payQuery(payee, input.amountPaise),
      payment: JSON.stringify({ key, entry: { type: 'expense', ...input, merchant, note: '', method: 'upi', date: today, shares: [], toAccountId: null, refundOfId: null, shareOfId: null, shareId: null } })
    }),
    onDone: onClose
  })
  return (
    <Sheet title="Pay" onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=amountPaise]" footer={<Button type="submit" className="flex-1" pending={form.pending}>Open Google Pay</Button>}>
      <div className="space-y-5">
        <div>
          <p className="text-xl leading-tight font-bold tracking-tight break-words">{merchant}</p>
          {payee.name && <p className="mt-0.5 text-sm break-all text-muted">{payee.upiId}</p>}
          <p className="mt-2 text-sm text-muted">{payee.name ? 'This name comes from the code. ' : ''}Check the name Google Pay shows before you enter your UPI PIN.</p>
        </div>
        <AmountField form={form} id="pay-amount" fixed={Boolean(payee.amountPaise)} keypad={keypad} onFocus={() => setKeypad(true)} />
        <FormError form={form} />
        <CategoryField form={form} categories={categories} recentIds={recent.categoryIds} />
        <div onFocus={() => setKeypad(false)}><SelectField form={form} name="accountId" label="Paid from" hint="Choose the same account in Google Pay." options={accountOptions(accounts)} /></div>
      </div>
    </Sheet>
  )
}
