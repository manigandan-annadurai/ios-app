import { CircleAlert } from 'lucide-react'
import { useId } from 'react'
import { useWatch } from 'react-hook-form'
import { formatMoney, parseRupees } from '../lib/money.js'

export const ErrorText = ({ id, children }) => children ? (
  <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm text-danger"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{children}</p>
) : null

export function Field({ label, hint, error, optional, children, className = '' }) {
  const id = useId()
  const message = error?.message
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children({ id, 'aria-invalid': message ? true : undefined, 'aria-describedby': [hint && `${id}-hint`, message && `${id}-error`].filter(Boolean).join(' ') || undefined })}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
      <ErrorText id={`${id}-error`}>{message}</ErrorText>
    </div>
  )
}
export const TextField = ({ form, name, type = 'text', placeholder, autoComplete = 'off', inputProps, ...rest }) => (
  <Field {...rest} error={form.getFieldState(name, form.formState).error}>
    {aria => <input {...aria} {...form.register(name)} type={type} placeholder={placeholder} autoComplete={autoComplete} className="control" {...inputProps} />}
  </Field>
)
export const SelectField = ({ form, name, options, placeholder, number, disabled, inputProps, ...rest }) => (
  <Field {...rest} error={form.getFieldState(name, form.formState).error}>
    {aria => (
      <select {...aria} {...form.register(name, number ? { setValueAs: v => v === '' || v === null ? null : Number(v) } : undefined)} disabled={disabled} className="control" {...inputProps}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )}
  </Field>
)
// Groups large amounts in Indian style underneath, where it cannot disturb the caret.
export function MoneyField({ form, name, hint, ...rest }) {
  const paise = parseRupees(useWatch({ control: form.control, name }))
  const echo = paise !== null && Math.abs(paise) >= 100_000 ? formatMoney(paise) : null
  return (
    <Field {...rest} hint={echo && hint ? `${echo}. ${hint}` : echo ?? hint} error={form.getFieldState(name, form.formState).error}>
      {aria => (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted" aria-hidden="true">₹</span>
          <input {...aria} {...form.register(name)} inputMode="decimal" autoComplete="off" placeholder="0" className="control pl-8" />
        </div>
      )}
    </Field>
  )
}
export const FormError = ({ form }) => form.errors.root ? <div role="alert" className="rounded-card bg-danger-soft px-4 pt-1.5 pb-3"><ErrorText>{form.errors.root.message}</ErrorText></div> : null

// oneLine slides sideways on a phone instead of taking more lines. extra comes after the last choice.
export function Choices({ legend, name, value, onChange, options, error, hideLegend, oneLine, extra }) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 text-sm font-semibold'}>{legend}</legend>
      <div className={oneLine ? '-mx-5 -my-1 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] motion-safe:scroll-smooth sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden' : 'flex flex-wrap gap-2'}>
        {options.map(o => (
          <label key={o.value} className="chip shrink-0 whitespace-nowrap cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />{o.icon}{o.label}
          </label>
        ))}
        {extra}
      </div>
      <ErrorText>{error?.message}</ErrorText>
    </fieldset>
  )
}
export function Segmented({ legend, name, value, onChange, options }) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex rounded-card bg-sunken p-1">
        {options.map(o => (
          <label key={o.value} className="relative flex min-h-9 flex-1 cursor-pointer whitespace-nowrap items-center justify-center rounded-[10px] px-2 text-center text-[13px] font-semibold text-muted transition-colors duration-300 hover:text-ink has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-brand sm:text-sm">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
