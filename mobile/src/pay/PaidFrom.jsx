import { useId } from 'react'
import { sameUpi, upiIdsOf } from '@app/lib/upi.js'

// UPI cannot pay from cash.
export const payingAccounts = accounts => accounts.filter(a => !a.archived && a.type !== 'cash')
// One choice for every UPI ID, and one for an account that has none.
export const payOptions = accounts => accounts.flatMap(a => {
  const ids = upiIdsOf(a)
  return (ids.length ? ids : [null]).map(upiId => ({ value: `${a.id} ${upiId ?? ''}`, accountId: a.id, upiId, name: a.name, note: upiId ?? (a.type === 'credit' ? 'Credit card' : 'No UPI ID added') }))
})
// An ID that has since been removed still leads to its account.
export const findOption = (options, last) => last && (options.find(o => o.accountId === last.accountId && sameUpi(o.upiId, last.upiId)) ?? options.find(o => o.accountId === last.accountId))

export function PaidFrom({ legend = 'Paid from', options, value, onChange, lastUsed }) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="grid gap-2">{options.map(o => (
        <label key={o.value} className="flex cursor-pointer items-center gap-3 rounded-card border bg-surface px-3.5 py-2.5 transition-colors has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="size-5 shrink-0 accent-brand" />
          <span className="min-w-0 flex-1"><span className="block font-semibold">{o.name}</span> <span className="block text-sm break-all text-muted">{o.note}</span></span>
          {o.value === lastUsed && <span className="shrink-0 text-[13px] text-muted">Last used here</span>}
        </label>
      ))}</div>
    </fieldset>
  )
}
