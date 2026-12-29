import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { z } from 'zod'
import { BrandMark } from '../../components/BrandMark.jsx'
import { Button, IconButton } from '../../components/Button.jsx'
import { Field, FormError, TextField } from '../../components/Field.jsx'
import { brand } from '../../config/brand.js'
import { api } from '../../lib/api.js'
import { useApiForm } from '../../lib/form.js'
import { useSession } from '../../lib/session.jsx'

const email = z.string().trim().min(1, 'Enter your email.').pipe(z.email('Enter a valid email address.'))
const COPY = {
  login: { title: 'Sign in', action: 'Sign in', other: 'New here?', link: 'Create an account', to: '/register', schema: z.object({ email, password: z.string().min(1, 'Enter your password.') }), defaults: { email: '', password: '' } },
  register: {
    title: 'Create your account', action: 'Create account', other: 'Already have an account?', link: 'Sign in', to: '/login',
    schema: z.object({ name: z.string().trim().min(1, 'Enter your name.').max(80), email, password: z.string().min(10, 'Use at least 10 characters.').max(128) }), defaults: { name: '', email: '', password: '' }
  }
}
export function AuthPage({ mode }) {
  const copy = COPY[mode]
  const { enter } = useSession()
  const { state } = useLocation()
  const [visible, setVisible] = useState(false)
  const form = useApiForm({ schema: copy.schema, defaultValues: copy.defaults, save: input => api.post(`/auth/${mode}`, input), onDone: enter })
  useEffect(() => { document.title = `${copy.title} · ${brand.name}` }, [copy.title])
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col justify-between gap-10 bg-panel p-6 text-[#F6F7F3] md:p-12">
        <BrandMark inverse />
        <div className="max-w-[24ch] lg:pb-8">
          <p className="text-2xl leading-tight font-bold tracking-tight text-mint md:text-[40px] md:leading-[1.15]">{brand.line}</p>
          <p className="mt-6 hidden max-w-[42ch] text-[#d5e4dc] lg:block">Bills, card statements and goal money are set aside first. What is left is yours to spend.</p>
        </div>
      </div>
      <div className="flex items-start px-6 py-10 md:px-12 lg:items-center">
        <form noValidate onSubmit={form.submit} className="mx-auto w-full max-w-[400px] space-y-5">
          <h1 className="text-[28px] font-bold tracking-tight">{copy.title}</h1>
          <FormError form={form} />
          {mode === 'register' && <TextField form={form} name="name" label="Name" autoComplete="name" />}
          <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
          <Field label="Password" hint={mode === 'register' ? 'At least 10 characters. A short sentence works well.' : undefined} error={form.errors.password}>
            {aria => (
              <div className="relative">
                <input {...aria} {...form.register('password')} type={visible ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="control pr-12" />
                <IconButton label={visible ? 'Hide password' : 'Show password'} icon={visible ? EyeOff : Eye} className="absolute top-0 right-0" onClick={() => setVisible(!visible)} />
              </div>
            )}
          </Field>
          <Button type="submit" className="w-full" pending={form.pending}>{copy.action}</Button>
          <p className="text-muted">{copy.other} <Link className="link" to={copy.to} state={state}>{copy.link}</Link></p>
        </form>
      </div>
    </main>
  )
}
