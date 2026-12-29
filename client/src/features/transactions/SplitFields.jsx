import { Plus, Users, X } from 'lucide-react'
import { useFieldArray, useWatch } from 'react-hook-form'
import { Button, IconButton } from '../../components/Button.jsx'
import { ErrorText } from '../../components/Field.jsx'
import { Money } from '../../components/Money.jsx'
import { parseRupees, toInput } from '../../lib/money.js'
import { useApi } from '../../lib/queries.js'

// Other people's parts of a payment. Whatever is left is your own share, and only that counts as spending.
export function SplitFields({ form, paise, onFocus }) {
  const people = useFieldArray({ control: form.control, name: 'shares', keyName: 'key' })
  const shares = useWatch({ control: form.control, name: 'shares' }) ?? []
  const names = useApi('/owed', { enabled: people.fields.length > 0 }).data?.people.map(p => p.name) ?? []
  const add = () => people.append({ name: '', amountPaise: '' }, { focusName: `shares.${people.fields.length}.name` })
  if (!people.fields.length) return <Button look="secondary" size="sm" icon={Users} onClick={add}>Split with others</Button>
  const equal = () => { const each = Math.floor(paise / (shares.length + 1)); shares.forEach((_, i) => form.setValue(`shares.${i}.amountPaise`, toInput(each), { shouldDirty: true, shouldValidate: form.formState.isSubmitted })) }
  const own = (paise ?? 0) - shares.reduce((n, s) => n + (parseRupees(s.amountPaise) ?? 0), 0)
  const errors = form.errors.shares
  return (
    <fieldset onFocus={onFocus}>
      <legend className="text-sm font-semibold">Split with others</legend>
      <ul className="mt-2 space-y-2">{people.fields.map((p, i) => {
        const message = errors?.[i]?.name?.message ?? errors?.[i]?.amountPaise?.message
        const about = { 'aria-invalid': message ? true : undefined, 'aria-describedby': message ? `share-${i}-error` : undefined }
        return (
          <li key={p.key} className="reveal">
            <div className="flex items-center gap-2">
              <input {...form.register(`shares.${i}.name`)} {...about} aria-label={`Person ${i + 1}`} placeholder="Name" list="split-people" maxLength={60} autoComplete="off" className="control flex-1" />
              <div className="relative w-28 shrink-0"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted" aria-hidden="true">₹</span><input {...form.register(`shares.${i}.amountPaise`)} {...about} aria-label={`Amount person ${i + 1} owes`} inputMode="decimal" autoComplete="off" placeholder="0" className="control pl-7" /></div>
              <IconButton label={`Remove person ${i + 1}`} icon={X} onClick={() => people.remove(i)} />
            </div>
            <ErrorText id={`share-${i}-error`}>{message}</ErrorText>
          </li>
        )
      })}</ul>
      <datalist id="split-people">{names.map(n => <option key={n} value={n} />)}</datalist>
      <div className="mt-2 flex flex-wrap gap-2"><Button look="quiet" size="sm" icon={Plus} onClick={add}>Add person</Button><Button look="quiet" size="sm" disabled={!paise} onClick={equal}>Split equally</Button></div>
      <p className={`mt-2 text-sm ${own < 0 ? 'text-danger' : 'text-muted'}`} aria-live="polite">{own < 0 ? 'The shares add up to more than you paid.' : <>Your share is <Money paise={own} className="font-semibold text-ink" />. Only this counts as spending.</>}</p>
      <ErrorText>{errors?.message ?? errors?.root?.message}</ErrorText>
    </fieldset>
  )
}
