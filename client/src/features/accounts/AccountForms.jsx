import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '../../components/Button.jsx'
import { Choices, FormError, MoneyField, TextField } from '../../components/Field.jsx'
import { ConfirmDialog, Sheet } from '../../components/Sheet.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { rupees, toInput } from '../../lib/money.js'
import { useAccounts } from '../../lib/queries.js'
import { useToday } from '../../lib/session.jsx'
import { upiIdsOf, upiProblem } from '../../lib/upi.js'
import { UpiIds } from './UpiIds.jsx'

const TYPES = [{ value: 'savings', label: 'Savings' }, { value: 'cash', label: 'Cash' }, { value: 'credit', label: 'Credit card' }]
const accountSchema = others => z.object({ upiIds: z.array(z.string()), upiDraft: z.string().trim(), name: z.string().trim().min(1, 'Enter a name.').max(60), type: z.string(), openingPaise: rupees({ min: -1e12, message: 'Enter the balance. Use 0 if it is empty.' }), creditLimitPaise: rupees({ optional: true }) })
  .transform(({ upiIds, upiDraft, ...a }, ctx) => {
    // An ID typed but not yet added is saved too.
    const problem = a.type === 'savings' && upiDraft && upiProblem(upiDraft, upiIds, others)
    if (problem) ctx.addIssue({ code: 'custom', path: ['upiDraft'], message: problem })
    const [upiId = null, ...otherUpiIds] = a.type !== 'savings' ? [] : upiDraft ? [...upiIds, upiDraft] : upiIds
    if (a.type !== 'credit') return { ...a, creditLimitPaise: null, upiId, otherUpiIds }
    if (!a.creditLimitPaise) ctx.addIssue({ code: 'custom', path: ['creditLimitPaise'], message: 'Enter the credit limit.' })
    return a
  })
export function AccountForm({ account, onClose, onDeleted }) {
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const others = (useAccounts().data ?? []).filter(a => a.id !== account?.id)
  const form = useApiForm({
    schema: accountSchema(others),
    defaultValues: { upiIds: account ? upiIdsOf(account) : [], upiDraft: '', name: account?.name ?? '', type: account?.type ?? 'savings', openingPaise: toInput(account?.openingPaise), creditLimitPaise: toInput(account?.creditLimitPaise) },
    save: (input, key) => account ? api.put(`/accounts/${account.id}`, { ...input, archived: account.archived }) : api.post('/accounts', input, key),
    onDone: () => { toast(account ? 'Account updated' : 'Account added'); onClose() }
  })
  const type = useWatch({ control: form.control, name: 'type' })
  const archive = useSave({
    save: () => api.put(`/accounts/${account.id}`, { name: account.name, type: account.type, openingPaise: account.openingPaise, creditLimitPaise: account.creditLimitPaise, archived: !account.archived }),
    onDone: () => { toast(account.archived ? 'Account restored' : 'Account archived'); onClose() }
  })
  const remove = useSave({ save: () => api.delete(`/accounts/${account.id}`), onDone: () => { toast('Account deleted'); onClose(); onDeleted?.() } })
  const credit = type === 'credit'
  return (
    <>
      <Sheet title={account ? 'Edit account' : 'Add account'} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=name]" footer={<Button type="submit" className="flex-1" pending={form.pending}>{account ? 'Save changes' : 'Add account'}</Button>}>
        <div className="space-y-5">
          <FormError form={form} />
          <TextField form={form} name="name" label="Account name" />
          {account?.type !== 'credit' && <Choices legend="Type" name="account-type" value={type} onChange={v => form.setValue('type', v, { shouldDirty: true })} options={account ? TYPES.slice(0, 2) : TYPES} />}
          <MoneyField form={form} name="openingPaise" label={credit ? 'Amount owed at the start' : 'Opening balance'} hint="As it stood before the transactions you log here. Changing it moves the current balance." />
          {credit && <MoneyField form={form} name="creditLimitPaise" label="Credit limit" />}
          {type === 'savings' && <UpiIds form={form} others={others} />}
          {account && (
            <div className="border-t pt-5">
              <div className="flex gap-3"><Button look="secondary" pending={archive.isPending} onClick={() => archive.mutate()}>{account.archived ? 'Restore' : 'Archive'}</Button><Button look="danger" icon={Trash2} onClick={() => setConfirming(true)}>Delete</Button></div>
              <p className="mt-3 text-sm text-muted">Archiving keeps history and needs a ₹0 balance. Only accounts without history can be deleted.</p>
              {archive.isError && <p role="alert" className="mt-2 text-sm font-medium text-danger">{archive.error.message}</p>}
            </div>
          )}
        </div>
      </Sheet>
      {confirming && <ConfirmDialog title={`Delete ${account.name}?`} onClose={() => { setConfirming(false); remove.reset() }} onConfirm={() => remove.mutate()} pending={remove.isPending} error={remove.error}>The account and its statements will be removed. This cannot be undone.</ConfirmDialog>}
    </>
  )
}

const statementSchema = z.object({ statementDate: z.string().min(1, 'Choose the statement date.'), dueDate: z.string().min(1, 'Choose the due date.'), balancePaise: rupees({ min: 0 }), minimumDuePaise: rupees({ min: 0 }) })
export function StatementForm({ account, statement, onClose }) {
  const toast = useToast()
  const today = useToday()
  const base = `/accounts/${account.id}/statements`
  const [confirming, setConfirming] = useState(false)
  const form = useApiForm({
    schema: statementSchema,
    defaultValues: { statementDate: statement?.statementDate ?? today, dueDate: statement?.dueDate ?? '', balancePaise: toInput(statement?.balancePaise), minimumDuePaise: toInput(statement?.minimumDuePaise) },
    save: input => statement ? api.put(`${base}/${statement.id}`, input) : api.post(base, input), onDone: () => { toast('Statement saved'); onClose() }
  })
  const remove = useSave({ save: () => api.delete(`${base}/${statement.id}`), onDone: () => { toast('Statement deleted'); onClose() } })
  return (
    <>
      <Sheet title={statement ? 'Edit statement' : 'Add statement'} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=balancePaise]" footer={<>{statement && <Button look="danger" icon={Trash2} onClick={() => setConfirming(true)}>Delete</Button>}<Button type="submit" className="flex-1" pending={form.pending}>Save statement</Button></>}>
        <div className="space-y-5">
          <p className="text-muted">Copy these from the bill your card sends. The newest statement is the one set aside before payday.</p>
          <FormError form={form} />
          <MoneyField form={form} name="balancePaise" label="Statement balance" />
          <MoneyField form={form} name="minimumDuePaise" label="Minimum due" />
          <TextField form={form} name="statementDate" type="date" label="Statement date" inputProps={{ max: today }} hint="Repayments from this date on reduce what is due." />
          <TextField form={form} name="dueDate" type="date" label="Payment due date" />
        </div>
      </Sheet>
      {confirming && <ConfirmDialog title="Delete this statement?" onClose={() => { setConfirming(false); remove.reset() }} onConfirm={() => remove.mutate()} pending={remove.isPending} error={remove.error}>Card transactions stay as they are. This cannot be undone.</ConfirmDialog>}
    </>
  )
}
