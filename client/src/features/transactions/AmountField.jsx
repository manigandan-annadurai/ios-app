import { useWatch } from 'react-hook-form'
import { ErrorText } from '../../components/Field.jsx'
import { formatMoney, parseRupees } from '../../lib/money.js'
import { Keypad, pressKey } from './Keypad.jsx'

const SIGN = { in: '+', out: '−', move: '', plain: '' }
// The large amount with its own keypad on phones, in the colour of where the money goes. A fixed amount can be read but not changed.
export function AmountField({ form, id, keypad, onFocus, fixed, tone, label = 'Amount' }) {
  const paise = parseRupees(useWatch({ control: form.control, name: 'amountPaise' }))
  const coarse = matchMedia('(max-width: 767px)').matches
  const error = form.errors.amountPaise
  return (
    <div data-tone={tone}>
      <div className={`rounded-card border-2 bg-tone-soft px-4 pt-2.5 pb-1.5 transition-colors duration-300 ${error ? 'border-danger' : tone === 'plain' ? 'border-line-strong/60 focus-within:border-line-strong' : 'border-transparent focus-within:border-tone/50'}`}>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="flex items-baseline gap-1.5 text-tone transition-colors duration-300">
        <span className="shrink-0 text-[32px] font-bold whitespace-nowrap" aria-hidden="true">{SIGN[tone]}₹</span>
        <input id={id} {...form.register('amountPaise')} readOnly={fixed} inputMode={coarse ? 'none' : 'decimal'} autoComplete="off" placeholder="0" onFocus={onFocus}
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : fixed ? `${id}-fixed` : undefined}
          className="w-full min-w-0 bg-transparent text-[40px] leading-tight font-bold tracking-tight outline-none placeholder:text-tone/40" />
        {paise >= 100_000 && <span className="shrink-0 text-sm text-muted">{formatMoney(paise)}</span>}
      </div>
      </div>
      {fixed && <p id={`${id}-fixed`} className="mt-1.5 text-sm text-muted">Set by the code.</p>}
      <ErrorText id={`${id}-error`}>{error?.message}</ErrorText>
      {keypad && !fixed && <Keypad onPress={key => form.setValue('amountPaise', pressKey(form.getValues('amountPaise'), key), { shouldDirty: true, shouldValidate: form.formState.isSubmitted })} />}
    </div>
  )
}
