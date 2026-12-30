import { ChevronDown, Link2, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Controller, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '../../components/Button.jsx'
import { Choices, FormError, Segmented, SelectField, TextField } from '../../components/Field.jsx'
import { ConfirmDialog, Sheet } from '../../components/Sheet.jsx'
import { Loaded } from '../../components/Status.jsx'
import { api, toQuery } from '../../lib/api.js'
import { formatDate, shiftMonth } from '../../lib/dates.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { markSaved } from '../../lib/motion.js'
import { parseRupees, rupees, toInput } from '../../lib/money.js'
import { useAccounts, useApi, useCategories } from '../../lib/queries.js'
import { shopKey } from '../../lib/shops.js'
import { useMoney, useToday } from '../../lib/session.jsx'
import { toneOf } from '../../lib/tones.js'
import { AmountField } from './AmountField.jsx'
import { CategoryField } from './CategoryField.jsx'
import { useReceipt } from './receipt.jsx'
import { SplitFields } from './SplitFields.jsx'
import { accountOptions, METHODS, options, TYPES } from './labels.js'

const need = message => z.string().nullish().transform(v => v || null).refine(Boolean, message)
const free = z.string().nullish().transform(v => v || null)
const common = { amountPaise: rupees(), accountId: need('Choose an account.'), date: z.string().min(1, 'Choose a date.'), note: z.string().max(500, 'Use up to 500 characters.') }
const drop = z.any().transform(() => null)
const none = z.any().transform(() => [])
const share = z.object({ id: z.string().nullish().transform(v => v || undefined), name: z.string().trim().min(1, 'Enter a name.').max(60, 'Use up to 60 characters.'), amountPaise: rupees() })
const entry = { ...common, shareOfId: drop, shareId: drop, categoryId: need('Choose a category.'), merchant: z.string().max(80, 'Use up to 80 characters.'), method: z.enum(Object.keys(METHODS)) }
const move = { ...common, shares: none, shareOfId: drop, shareId: drop, categoryId: drop, refundOfId: drop, merchant: z.any().transform(() => ''), method: z.any().transform(() => 'bank') }
const schema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('expense'), ...entry, shares: z.array(share), toAccountId: drop, refundOfId: drop }), z.object({ type: z.literal('income'), ...entry, shares: none, toAccountId: drop, refundOfId: drop }),
  z.object({ type: z.literal('refund'), ...entry, shares: none, toAccountId: drop, refundOfId: free }),
  z.object({ type: z.literal('payback'), ...common, categoryId: drop, toAccountId: drop, refundOfId: drop, shares: none, shareOfId: need('Choose who paid you back.'), shareId: need('Choose who paid you back.'), merchant: z.string(), method: z.enum(Object.keys(METHODS)) }),
  z.object({ type: z.literal('transfer'), ...move, toAccountId: need('Choose a destination account.') }), z.object({ type: z.literal('repayment'), ...move, toAccountId: need('Choose the card to repay.') })
])

// Loading usually takes a moment, so its sheet waits before it opens. Once open it finishes sliding up before the form
// takes its place: replacing a sheet that is still opening makes Ionic fail.
function useCalmLoading(ready) {
  const [step, setStep] = useState(ready ? 'form' : 'wait')
  const opened = useRef(0)
  useEffect(() => {
    if (step === 'form') return
    if (step === 'wait' && ready) return setStep('form')
    if (step === 'loading' && !ready) return
    const timer = step === 'wait' ? setTimeout(() => { opened.current = Date.now(); setStep('loading') }, 400) : setTimeout(() => setStep('form'), Math.max(0, opened.current + 800 - Date.now()))
    return () => clearTimeout(timer)
  }, [ready, step])
  return step
}
export function TransactionSheet(props) {
  const accounts = useAccounts()
  const categories = useCategories()
  const defaults = useApi('/transactions/defaults')
  const failed = [accounts, categories, defaults].find(q => q.isError && !q.data)
  const ready = accounts.data && categories.data && defaults.data
  const usable = Boolean(ready && accounts.data.some(a => !a.archived))
  const step = useCalmLoading(usable)
  if (step === 'wait') return null
  if (step === 'loading') {
    return (
      <Sheet title={props.transaction ? 'Edit transaction' : 'Add transaction'} onClose={props.onClose}>
        {ready && !usable ? <p>Add an account first. Every transaction belongs to one.</p> : <Loaded query={failed ?? { data: undefined }}>{() => null}</Loaded>}
      </Sheet>
    )
  }
  return <EntryForm {...props} accounts={accounts.data} categories={categories.data} recent={defaults.data} />
}

function EntryForm({ transaction, preset = {}, open, onClose, onSaved, accounts, categories, recent }) {
  const today = useToday()
  const { money } = useMoney()
  const typeName = useId()
  const [keypad, setKeypad] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const kept = [transaction?.accountId, transaction?.toAccountId]
  const usable = accounts.filter(a => !a.archived || kept.includes(a.id))
  const liquid = usable.filter(a => a.type !== 'credit')
  const cards = usable.filter(a => a.type === 'credit')
  const remembered = usable.find(a => a.id === recent.accountId && !a.archived)?.id ?? (liquid[0] ?? usable[0]).id
  const initial = transaction
    ? { ...transaction, amountPaise: toInput(transaction.amountPaise), date: transaction.localDate, shares: (transaction.shares ?? []).map(s => ({ ...s, amountPaise: toInput(s.amountPaise) })) }
    : { type: 'expense', amountPaise: '', accountId: remembered, toAccountId: '', categoryId: '', merchant: '', note: '', method: recent.method, refundOfId: '', shares: [], shareOfId: '', shareId: '', date: today, ...preset }
  const fields = ['type', 'amountPaise', 'accountId', 'toAccountId', 'categoryId', 'merchant', 'note', 'method', 'refundOfId', 'shares', 'shareOfId', 'shareId', 'date']
  const form = useApiForm({
    schema, defaultValues: Object.fromEntries(fields.map(f => [f, initial[f] ?? ''])),
    // A new entry comes first, because the photo belongs to it. Trying again after a failed photo does not add it twice.
    save: async (input, key) => {
      if (!transaction) { const added = await api.post('/transactions', input, key); await receipt.save(added.id); return added }
      await receipt.save(transaction.id)
      return api.put(`/transactions/${transaction.id}`, { ...input, version: transaction.version })
    },
    onDone: t => { markSaved(t.id); onSaved(transaction ? 'Transaction updated' : t.type === 'payback' ? `${money(t.amountPaise)} back from ${t.merchant} saved` : `${TYPES[t.type]} of ${money(t.amountPaise)} saved`, transaction ? undefined : { tone: toneOf(t.type), title: `${TYPES[t.type]} saved`, amountPaise: t.amountPaise }) }
  })
  const remove = useSave({ save: () => api.delete(`/transactions/${transaction.id}`), onDone: () => onSaved('Transaction deleted') })
  const [type, amount, categoryId, refundOfId, accountId, toAccountId] = useWatch({ control: form.control, name: ['type', 'amountPaise', 'categoryId', 'refundOfId', 'accountId', 'toAccountId'] })
  const receipt = useReceipt(transaction, type)
  const payback = type === 'payback'
  const moves = type === 'transfer' || type === 'repayment'
  const tone = toneOf(type)
  const kind = type === 'income' ? 'income' : 'expense'
  const fitting = categories.filter(c => c.kind === kind && (!c.archived || c.id === transaction?.categoryId))

  // Only accounts that are valid for the new type stay selected.
  const changeType = next => {
    form.setValue('type', next, { shouldDirty: true })
    form.clearErrors()
    if (categoryId && !categories.some(c => c.id === categoryId && c.kind === (next === 'income' ? 'income' : 'expense'))) form.setValue('categoryId', '')
    if (next !== 'expense') form.setValue('shares', [])
    if (next !== 'refund') form.setValue('refundOfId', '')
    if (next !== 'expense' && next !== 'refund' && !liquid.some(a => a.id === accountId)) form.setValue('accountId', liquid[0]?.id ?? '')
    if (next === 'repayment') form.setValue('toAccountId', cards[0]?.id ?? '')
    if (next === 'transfer') form.setValue('toAccountId', liquid.find(a => a.id !== form.getValues('accountId'))?.id ?? '')
  }
  const originals = useApi(`/transactions${toQuery({ types: 'expense', from: `${shiftMonth(today.slice(0, 7), -5)}-01`, limit: 100 })}`, { enabled: type === 'refund' })
  const originalRow = useApi(`/transactions/${refundOfId}`, { enabled: type === 'refund' && Boolean(refundOfId) })
  const linked = originals.data?.items.find(t => t.id === refundOfId) ?? originalRow.data
  useEffect(() => { if (linked) form.setValue('categoryId', linked.categoryId) }, [linked?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const originalList = [...(linked && !originals.data?.items.includes(linked) ? [linked] : []), ...(originals.data?.items ?? [])]

  // A shop you have used before brings back its category, account and method. Anything you chose yourself is left alone.
  const merchant = useWatch({ control: form.control, name: 'merchant' })
  const filled = useRef({ categoryId: initial.categoryId ?? '', accountId: initial.accountId, method: initial.method })
  const [recalled, setRecalled] = useState(null)
  useEffect(() => {
    const key = shopKey(merchant ?? '')
    const shop = !transaction && type === 'expense' && recent.shops.find(s => s.key === key)
    if (!shop) return setRecalled(null)
    const fits = { categoryId: fitting.some(c => c.id === shop.categoryId), accountId: usable.some(a => a.id === shop.accountId), method: true }
    for (const name of Object.keys(fits)) {
      if (!fits[name] || form.getValues(name) !== filled.current[name]) continue
      form.setValue(name, shop[name], { shouldValidate: form.formState.isSubmitted })
      filled.current[name] = shop[name]
    }
    setRecalled(key)
  }, [merchant, type]) // eslint-disable-line react-hooks/exhaustive-deps

  const paise = parseRupees(amount)
  // Everything that is usually left as it is. It opens by itself when it already holds something, or a problem to fix.
  const [details, setDetails] = useState(Boolean(transaction || (!payback && (preset.merchant || preset.note))))
  const [method, date, note, shares] = useWatch({ control: form.control, name: ['method', 'date', 'note', 'shares'] })
  const wrong = ['merchant', 'method', 'date', 'note', 'shares'].some(f => form.errors[f])
  useEffect(() => { if (wrong) setDetails(true) }, [wrong])
  const filledIn = [!moves && !payback && merchant, shares?.length > 0 && 'split', note && 'note', receipt.dirty && 'receipt'].filter(Boolean)
  const canAdd = [!moves && !payback && (type === 'income' ? 'who paid' : 'a shop'), 'a note', receipt.field && 'a receipt'].filter(Boolean)
  const summary = [date === today ? 'Today' : date && formatDate(date), !moves && METHODS[method], ...filledIn].filter(Boolean).join(', ') + (filledIn.length ? '' : `. Add ${canAdd.length > 1 ? `${canAdd.slice(0, -1).join(', ')} or ${canAdd.at(-1)}` : canAdd[0]}`)
  const typeOptions = options({ ...TYPES, repayment: 'Repay' }).filter(o => o.value !== 'payback' && (o.value !== 'repayment' || cards.length || type === 'repayment') && (o.value !== 'transfer' || liquid.length > 1 || type === 'transfer') && (!transaction?.occurrenceId || o.value === type))
  return (
    <>
      <Sheet title={transaction ? 'Edit transaction' : 'Add transaction'} onClose={onClose} onSubmit={form.submit} dirty={form.dirty || receipt.dirty} initialFocus="[name=amountPaise]"
        footer={<>
          {transaction && <Button look="danger" icon={Trash2} onClick={() => setConfirming(true)}>Delete</Button>}
          <Button type="submit" className="flex-1" pending={form.pending || receipt.pending}>{transaction ? 'Save changes' : `Save ${TYPES[type].toLowerCase()}`}</Button>
        </>}>
        <div className="space-y-5">
          {payback ? <p className="font-semibold">{initial.merchant} paid you back</p> : <Segmented legend="Transaction type" name={typeName} value={type} onChange={changeType} options={typeOptions} />}
          <AmountField form={form} id="entry-amount" tone={tone} keypad={keypad} onFocus={() => setKeypad(true)} />
          <FormError form={form} />
          {transaction?.occurrenceId && <p className="flex items-start gap-2 text-sm text-muted"><Link2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />This pays a scheduled bill. You can unlink it from Bills & debt.</p>}
          {type === 'refund' && (
            <SelectField form={form} name="refundOfId" label="Original expense" hint="Linking keeps the refund from exceeding what you paid." options={[{ value: '', label: 'Not linked' }, ...originalList.map(t => ({ value: t.id, label: `${formatDate(t.localDate)}, ${t.merchant || categories.find(c => c.id === t.categoryId)?.name}, ${money(t.amountPaise)}` }))]} />
          )}
          {!moves && !payback && !(type === 'refund' && linked) && (
            <CategoryField form={form} categories={fitting} recentIds={recent.categoryIds} />
          )}
          <SelectField form={form} name="accountId" label={type === 'income' || payback ? 'Received in' : type === 'refund' ? 'Refunded to' : moves ? 'From' : 'Paid from'} options={accountOptions(moves || payback || type === 'income' ? liquid : usable)} />
          {moves && <SelectField form={form} name="toAccountId" label={type === 'repayment' ? 'Card' : 'To'} placeholder="Choose an account" options={accountOptions(type === 'repayment' ? cards : liquid.filter(a => a.id !== accountId || a.id === toAccountId))} />}
          <button type="button" aria-expanded={details} onClick={() => { setDetails(!details); setKeypad(false) }} className="row-hover flex min-h-14 w-full items-center gap-3 rounded-card border bg-surface px-4 py-2 text-left">
            <span className="min-w-0 flex-1"><span className="block font-semibold">More details</span>{!details && <span className="block truncate text-sm text-muted">{summary}</span>}</span>
            <ChevronDown className={`size-5 shrink-0 text-muted transition-transform duration-200 ${details ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {details && <div className="reveal space-y-5">
            {!moves && !payback && <div onFocus={() => setKeypad(false)}><TextField form={form} name="merchant" label={type === 'income' ? 'Received from' : 'Merchant'} hint={recalled ? 'Filled in the way you recorded this shop last time.' : undefined} optional inputProps={{ list: 'recent-merchants', maxLength: 80 }} /><datalist id="recent-merchants">{recent.merchants.map(m => <option key={m} value={m} />)}</datalist></div>}
            <TextField form={form} name="date" type="date" label="Date" inputProps={{ max: today }} />
            {!moves && <Controller control={form.control} name="method" render={({ field }) => <Choices legend="Payment method" name={`${typeName}-method`} value={field.value} onChange={field.onChange} options={options({ ...METHODS, bank: 'Bank' })} />} />}
            <div onFocus={() => setKeypad(false)}><TextField form={form} name="note" label="Note" optional /></div>
            {receipt.field}
            {type === 'expense' && <SplitFields form={form} paise={paise} onFocus={() => setKeypad(false)} />}
          </div>}
          {transaction?.type === 'expense' && (
            <Button look="secondary" icon={Undo2} onClick={() => open({ preset: { type: 'refund', refundOfId: transaction.id, categoryId: transaction.categoryId, accountId: transaction.accountId, merchant: transaction.merchant, method: transaction.method } })}>Record a refund</Button>
          )}
        </div>
      </Sheet>
      {confirming && (
        <ConfirmDialog title="Delete this transaction?" onClose={() => { setConfirming(false); remove.reset() }} onConfirm={() => remove.mutate()} pending={remove.isPending} error={remove.error}>
          <p>{money(transaction.amountPaise)} on {formatDate(transaction.localDate)}. Balances and reports will update, and this cannot be undone.{transaction.occurrenceId && ' The bill it paid will be due again.'}</p>
        </ConfirmDialog>
      )}
    </>
  )
}
