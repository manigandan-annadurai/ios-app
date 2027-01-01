import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@app/components/Button.jsx'
import { FormError, SelectField, TextField } from '@app/components/Field.jsx'
import { Sheet } from '@app/components/Sheet.jsx'
import { Loaded } from '@app/components/Status.jsx'
import { brand } from '@app/config/brand.js'
import { AmountField } from '@app/features/transactions/AmountField.jsx'
import { accountOptions } from '@app/features/transactions/labels.js'
import { api } from '@app/lib/api.js'
import { useApiForm } from '@app/lib/form.js'
import { rupees } from '@app/lib/money.js'
import { hasName } from '@app/lib/person.js'
import { useAccounts } from '@app/lib/queries.js'
import { useSession, useToday } from '@app/lib/session.jsx'
import { isUpiId, sameUpi, upiIdsOf } from '@app/lib/upi.js'
import { InsideSteps } from './InsideSteps.jsx'
import { startPayment } from './start.js'
import { selfTransferQuery } from './upi.js'

const has = (account, upiId) => upiIdsOf(account).some(id => sameUpi(id, upiId))

export function TransferSheet({ to, onClose }) {
  const title = to ? 'Add money' : 'Self transfer'
  const query = useAccounts()
  const banks = query.data?.filter(a => a.type === 'savings' && !a.archived)
  if (!banks) return <Sheet title={title} onClose={onClose}><Loaded query={query}>{() => null}</Loaded></Sheet>
  if (banks.length < 2) return <Sheet title={title} onClose={onClose}><p>Google Pay moves money from one of your banks to another. Add your other bank under Accounts first.</p></Sheet>
  return <TransferForm title={title} banks={banks} start={to} onClose={onClose} />
}
function TransferForm({ title, banks, start, onClose }) {
  const today = useToday()
  const { user } = useSession()
  const [keypad, setKeypad] = useState(true)
  const [inside, setInside] = useState(null)
  const bank = id => banks.find(a => a.id === id)
  const receiver = bank(start) ?? banks[1]
  // The money most likely comes from the bank that holds the most.
  const sender = start ? banks.filter(a => a !== receiver).reduce((most, a) => a.balancePaise > most.balancePaise ? a : most) : banks[0]
  const form = useApiForm({
    schema: z.object({ amountPaise: rupees(), accountId: z.string(), toAccountId: z.string(), upiId: z.string().trim().min(1, 'Enter the UPI ID of the bank that receives the money.').refine(isUpiId, 'Enter a UPI ID such as name@okbank.') })
      .superRefine((t, ctx) => {
        if (t.accountId === t.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Choose two different banks.' })
        // One UPI ID always pays into one bank, so this money could land where it started.
        const other = banks.find(a => a.id !== t.toAccountId && has(a, t.upiId))
        if (other) ctx.addIssue({ code: 'custom', path: ['upiId'], message: `${other.name} already uses this UPI ID. Each bank needs its own.` })
      }),
    defaultValues: { amountPaise: '', accountId: sender.id, toAccountId: receiver.id, upiId: receiver.upiId ?? '' },
    save: async ({ upiId, ...move }, key) => {
      const to = bank(move.toAccountId)
      if (!has(to, upiId)) await api.put(`/accounts/${to.id}`, { name: to.name, type: to.type, openingPaise: to.openingPaise, creditLimitPaise: null, archived: false, upiId })
      await startPayment({ inside: Boolean(inside), upiId, query: selfTransferQuery({ upiId, name: hasName(user) ? user.name : to.name, amountPaise: move.amountPaise }), key, entry: { type: 'transfer', ...move, method: 'bank', date: today } })
    },
    onDone: onClose
  })
  const [from, to] = useWatch({ control: form.control, name: ['accountId', 'toAccountId'] })
  const receive = id => { form.setValue('toAccountId', id); form.setValue('upiId', bank(id).upiId ?? ''); form.clearErrors(['toAccountId', 'upiId']) }
  // Picking the same bank on one side moves the other side away from it.
  const other = id => banks.find(a => a.id !== id).id
  if (inside) return (
    <Sheet title="Pay inside Google Pay" onClose={onClose} dirty footer={<><Button look="secondary" onClick={() => setInside(null)}>Back</Button><Button className="flex-1" pending={form.pending} onClick={form.submit}>Copy and open</Button></>}>
      <FormError form={form} />
      <InsideSteps transfer upiId={inside.upiId} amountPaise={inside.amountPaise} to={bank(inside.toAccountId).name} from={bank(inside.accountId).name} />
    </Sheet>
  )
  return (
    <Sheet title={title} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=amountPaise]" footer={<div className="grid flex-1 gap-2"><Button type="submit" pending={form.pending}>Open Google Pay</Button><Button look="secondary" disabled={form.pending} onClick={form.handleSubmit(setInside)}>Pay inside Google Pay</Button></div>}>
      <div className="space-y-5">
        <AmountField form={form} id="transfer-amount" tone="move" keypad={keypad} onFocus={() => setKeypad(true)} />
        <FormError form={form} />
        <div className="space-y-5" onFocus={() => setKeypad(false)}>
          <SelectField form={form} name="accountId" label="From" hint={`Choose this same bank in Google Pay. ${brand.name} cannot choose it for you.`} options={accountOptions(banks)} inputProps={{ onChange: e => { form.setValue('accountId', e.target.value); if (e.target.value === to) receive(other(to)) } }} />
          <SelectField form={form} name="toAccountId" label="To" options={accountOptions(banks)} inputProps={{ onChange: e => { receive(e.target.value); if (e.target.value === from) form.setValue('accountId', other(from)) } }} />
          <TextField form={form} name="upiId" label={`UPI ID of ${bank(to).name}`} hint="Your own UPI ID that pays into this bank. It is saved for next time." placeholder="name@okbank" inputProps={{ inputMode: 'email', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, maxLength: 320 }} />
        </div>
        <p className="text-sm text-muted">Check that Google Pay shows your own name before you enter your UPI PIN.</p>
      </div>
    </Sheet>
  )
}
