import { Check, Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { BrandMark } from '@app/components/BrandMark.jsx'
import { IconButton } from '@app/components/Button.jsx'
import { Field } from '@app/components/Field.jsx'
import { usePartOfDay } from '@app/features/greeting/Greeting.jsx'
import { Sky, useDark } from '@mobile/scenery/Scenery.jsx'
import { brand } from '@app/config/brand.js'

export const emailRule = z.string().trim().min(1, 'Enter your email.').pipe(z.email('Enter a valid email address.'))
// Supabase reads the first 72 bytes of a password and no more.
export const newPasswordRule = z.string().min(10, 'Use at least 10 characters.').refine(p => new TextEncoder().encode(p).length <= 72, 'This password is too long. Use up to 72 characters.')

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
/** The sky and the name on top, and the page on a card below. Side by side on a computer. */
export function AuthLayout({ title, line, children, tall }) {
  const part = usePartOfDay(ZONE)
  const dark = useDark()
  useEffect(() => { document.title = `${title} · ${brand.name}` }, [title])
  useEffect(() => {
    Object.assign(document.documentElement.dataset, { page: 'sign-in', part }) // the status bar follows the sky
    return () => { delete document.documentElement.dataset.page; delete document.documentElement.dataset.part }
  }, [part])
  return (
    <main className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className={`auth-head relative shrink-0 ${tall ? 'h-[calc(196px+var(--drop))]' : 'h-[calc(238px+var(--drop))] [@media(max-height:640px)]:h-[calc(196px+var(--drop))]'} lg:h-auto`}>
        <div className="auth-sky" data-part={part} data-low={tall || undefined} aria-hidden="true"><Sky part={part} dark={dark} /></div>
        <div className={`auth-name relative px-6 lg:px-12 lg:pt-11 ${tall ? 'pt-[calc(52px+var(--drop))]' : 'pt-[calc(66px+var(--drop))] [@media(max-height:640px)]:pt-[calc(52px+var(--drop))]'}`} data-light={dark || part === 'night'}>
          <div className="flex items-center gap-3">
            <span className="[&_svg]:size-[50px]"><BrandMark compact /></span>
            <div className="lg:hidden"><p className="text-2xl leading-tight font-bold tracking-tight">{brand.name}</p><p className="text-[13.5px]">Know what is free to spend</p></div>
            <p className="hidden text-2xl font-bold tracking-tight lg:block">{brand.name}</p>
          </div>
          <p className="mt-12 hidden max-w-[15ch] text-[40px] leading-[1.12] font-bold tracking-tight lg:block">{brand.line}</p>
        </div>
      </div>
      <div className="relative z-10 -mt-6 flex-1 rounded-t-[24px] bg-canvas px-6 pt-6 pb-[calc(40px+var(--ion-safe-area-bottom,0px))] lg:mt-0 lg:grid lg:items-center lg:rounded-none">
        <div key={title} className="step-next mx-auto w-full max-w-[400px]">
          <h1 className="text-[26px] leading-tight font-bold tracking-tight">{title}</h1>
          <p className="mt-1.5 mb-5 text-muted">{line}</p>
          {children}
        </div>
      </div>
    </main>
  )
}
export function IconField({ form, name, label, icon: Icon, type = 'text', ...input }) {
  return (
    <Field label={label} error={form.errors[name]}>
      {aria => <div className="relative"><Icon className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted" aria-hidden="true" /><input {...aria} {...form.register(name)} type={type} {...input} className="control h-12 pl-11" /></div>}
    </Field>
  )
}
/** fresh: a new password, whose length is checked while it is typed. */
export function PasswordField({ form, name = 'password', label = 'Password', icon: Icon, fresh }) {
  const [visible, setVisible] = useState(false)
  const length = useWatch({ control: form.control, name }).length
  const good = fresh && length >= 10 && !form.errors[name]
  return (
    <div>
      <Field label={label} error={form.errors[name]} hint={fresh && !good && !form.errors[name] ? 'At least 10 characters. A short sentence works well.' : undefined}>
        {aria => (
          <div className="relative">
            <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted" aria-hidden="true" />
            <input {...aria} {...form.register(name)} type={visible ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} autoCapitalize="none" className="control h-12 pr-12 pl-11" />
            <IconButton label={visible ? 'Hide password' : 'Show password'} icon={visible ? EyeOff : Eye} className="absolute top-0.5 right-0.5" onClick={() => setVisible(!visible)} />
          </div>
        )}
      </Field>
      {good && <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-in"><Check className="size-4" strokeWidth={2.6} aria-hidden="true" />{length} characters. Good length.</p>}
    </div>
  )
}
/** Six boxes drawn over one real field, so pasting, the keyboard's suggestion and screen readers all work. */
export function CodeField({ form }) {
  const code = useWatch({ control: form.control, name: 'code' })
  const { onChange, ...field } = form.register('code')
  return (
    <Field label="Code" error={form.errors.code}>
      {aria => (
        <div className="group relative">
          <input {...aria} {...field} onChange={e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); return onChange(e) }} inputMode="numeric" autoComplete="one-time-code" autoFocus className="absolute inset-0 z-10 h-14 w-full cursor-text text-base opacity-0" />
          <div className="grid grid-cols-6 gap-2" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map(i => <span key={i} data-next={i === Math.min(code.length, 5) || undefined} className={`grid h-14 place-items-center rounded-card border bg-surface text-2xl font-bold ${form.errors.code ? 'border-danger' : 'border-line-strong/60'} group-focus-within:data-next:border-2 group-focus-within:data-next:border-brand`}>{code[i]}</span>)}
          </div>
        </div>
      )}
    </Field>
  )
}
