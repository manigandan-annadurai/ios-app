import { useWatch } from 'react-hook-form'
import { ErrorText } from '../../components/Field.jsx'
import { formatMoney, parseRupees } from '../../lib/money.js'
import { Keypad, pressKey } from './Keypad.jsx'

// The large amount with its own keypad on phones. A fixed amount can be read but not changed.
export function AmountField({ form, id, keypad, onFocus, fixed }) {
  const paise = parseRupees(useWatch({ control: form.control, name: 'amountPaise' }))
  const coarse = matchMedia('(max-width: 767px)').matches
  const error = form.errors.amountPaise
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">Amount</label>
      <div className={`mt-1 flex items-baseline gap-1.5 border-b-2 pb-1 ${error ? 'border-danger' : 'border-line-strong/60 focus-within:border-brand'}`}>
        <span className="text-2xl font-semibold text-muted" aria-hidden="true">₹</span>
        <input id={id} {...form.register('amountPaise')} readOnly={fixed} inputMode={coarse ? 'none' : 'decimal'} autoComplete="off" placeholder="0" onFocus={onFocus}
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : fixed ? `${id}-fixed` : undefined}
          className="w-full min-w-0 bg-transparent text-[40px] leading-tight font-bold tracking-tight outline-none placeholder:text-line-strong/60" />
        {paise >= 100_000 && <span className="shrink-0 text-sm text-muted">{formatMoney(paise)}</span>}
      </div>
      {fixed && <p id={`${id}-fixed`} className="mt-1.5 text-sm text-muted">Set by the code.</p>}
      <ErrorText id={`${id}-error`}>{error?.message}</ErrorText>
      {keypad && !fixed && <Keypad onPress={key => form.setValue('amountPaise', pressKey(form.getValues('amountPaise'), key), { shouldDirty: true, shouldValidate: form.formState.isSubmitted })} />}
    </div>
  )
}
