import { LockKeyhole, Mail, ShieldCheck, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { Button } from '@app/components/Button.jsx'
import { FormError } from '@app/components/Field.jsx'
import { useToast } from '@app/components/Toast.jsx'
import { useApiForm } from '@app/lib/form.js'
import * as actions from './actions.js'
import { AuthLayout, CodeField, emailRule, IconField, newPasswordRule, PasswordField } from './parts.jsx'

const Submit = ({ form, children }) => <Button type="submit" className="h-12 w-full text-base" pending={form.pending}>{children}</Button>
const Other = ({ text, to, link }) => <p className="text-center text-muted">{text} <Link className="link" to={to}>{link}</Link></p>
const emailInput = { type: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false }

function SignIn() {
  const go = useNavigate()
  const form = useApiForm({
    schema: z.object({ email: emailRule, password: z.string().min(1, 'Enter your password.') }), defaultValues: { email: useLocation().state?.email ?? '', password: '' },
    save: async input => {
      try { await actions.signIn(input) } catch (err) {
        if (err.code !== 'email_not_confirmed') { form.resetField('password'); form.setFocus('password'); throw err }
        await actions.resendCode(input.email)
        go('/confirm', { state: { email: input.email } })
      }
    }
  })
  return (
    <AuthLayout title="Welcome back" line="Sign in to see what is free to spend.">
      <form noValidate onSubmit={form.submit} className="space-y-4">
        <FormError form={form} />
        <IconField form={form} name="email" label="Email" icon={Mail} {...emailInput} />
        <PasswordField form={form} icon={LockKeyhole} />
        <p className="text-right"><Link className="link" to="/forgot">Forgot password?</Link></p>
        <Submit form={form}>Sign in</Submit>
        <Other text="New here?" to="/register" link="Create an account" />
      </form>
    </AuthLayout>
  )
}
function Register() {
  const go = useNavigate()
  const form = useApiForm({
    schema: z.object({ name: z.string().trim().min(1, 'Enter your name.').max(60, 'Use up to 60 characters.'), email: emailRule, password: newPasswordRule }), defaultValues: { name: '', email: '', password: '' },
    save: actions.register, onDone: ({ confirm }, input) => { if (confirm) go('/confirm', { state: { email: input.email } }) }
  })
  return (
    <AuthLayout tall title="Create your account" line="It takes less than a minute.">
      <form noValidate onSubmit={form.submit} className="space-y-4">
        <FormError form={form} />
        <IconField form={form} name="name" label="Name" icon={User} autoComplete="name" />
        <IconField form={form} name="email" label="Email" icon={Mail} {...emailInput} />
        <PasswordField form={form} icon={LockKeyhole} fresh />
        <Submit form={form}>Create account</Submit>
        <Other text="Already have an account?" to="/login" link="Sign in" />
      </form>
    </AuthLayout>
  )
}
function SendAgain({ send }) {
  const [left, setLeft] = useState(60)
  const [pending, setPending] = useState(false)
  const toast = useToast()
  useEffect(() => {
    if (!left) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])
  const again = async () => {
    setPending(true)
    try { await send(); toast('New code sent') } catch (err) { toast(err.message, 'warn') }
    setPending(false)
    setLeft(60)
  }
  return <p className="flex min-h-11 items-center justify-center gap-1.5 text-muted">Nothing arrived? {left ? <span>Send again in {`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</span> : <button type="button" className="link min-h-11" disabled={pending} onClick={again}>Send again</button>}</p>
}
function Code({ check, send, back, backText, hint }) {
  const email = useLocation().state?.email
  const form = useApiForm({ schema: z.object({ code: z.string().length(6, 'Enter all 6 digits.') }), defaultValues: { code: '' }, save: input => check(email, input.code) })
  if (!email) return <Navigate to="/login" replace />
  return (
    <AuthLayout title="Check your email" line={<>We sent an email to <b className="font-semibold break-words text-ink">{email}</b>. Type its 6-digit code here, or open its link.</>}>
      <form noValidate onSubmit={form.submit} className="space-y-4">
        <FormError form={form} />
        <CodeField form={form} />
        <p className="text-sm text-muted">It works for 10 minutes. Look in spam if it is not there.{hint}</p>
        <Submit form={form}>Confirm</Submit>
        <div><SendAgain send={() => send(email)} /><p className="text-center"><Link className="link inline-block py-2" to={back}>{backText}</Link></p></div>
      </form>
    </AuthLayout>
  )
}
function Forgot() {
  const go = useNavigate()
  const form = useApiForm({ schema: z.object({ email: emailRule }), defaultValues: { email: '' }, save: actions.forgot, onDone: (_, input) => go('/reset', { state: { email: input.email } }) })
  return (
    <AuthLayout title="Forgot your password?" line="We will send a code to your email, if it has an account.">
      <form noValidate onSubmit={form.submit} className="space-y-4">
        <FormError form={form} />
        <IconField form={form} name="email" label="Email" icon={Mail} {...emailInput} />
        <Submit form={form}>Send code</Submit>
        <p className="text-center"><Link className="link" to="/login">Back to sign in</Link></p>
      </form>
    </AuthLayout>
  )
}
export function NewPassword({ onDone }) {
  const form = useApiForm({ schema: z.object({ password: newPasswordRule }), defaultValues: { password: '' }, save: input => actions.choosePassword(input.password), onDone })
  return (
    <AuthLayout title="Choose a new password" line="You will be signed out on your other devices.">
      <form noValidate onSubmit={form.submit} className="space-y-4">
        <FormError form={form} />
        <PasswordField form={form} label="New password" icon={LockKeyhole} fresh />
        <Submit form={form}>Save and sign in</Submit>
        <p className="flex gap-2.5 text-sm text-muted"><ShieldCheck className="size-5 shrink-0" aria-hidden="true" />We will never ask for your bank password, card number or UPI PIN.</p>
      </form>
    </AuthLayout>
  )
}
/** onReset runs before a reset code is checked, so the app asks for a new password before anything else. */
export const AuthPages = ({ onReset }) => (
  <Routes>
    <Route path="/login" element={<SignIn />} />
    <Route path="/register" element={<Register />} />
    <Route path="/confirm" element={<Code check={actions.confirmEmail} send={actions.resendCode} back="/register" backText="Use another email" hint={<> If you already have an account, <Link className="link" to="/login">sign in</Link> instead.</>} />} />
    <Route path="/forgot" element={<Forgot />} />
    <Route path="/reset" element={<Code check={async (email, code) => { onReset(true); try { await actions.confirmReset(email, code) } catch (err) { onReset(false); throw err } }} send={email => actions.forgot({ email })} back="/login" backText="Back to sign in" />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
)
