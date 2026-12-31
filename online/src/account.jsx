import { useMutation } from '@tanstack/react-query'
import { LockKeyhole } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@app/components/Button.jsx'
import { FormError } from '@app/components/Field.jsx'
import { Sheet } from '@app/components/Sheet.jsx'
import { useToast } from '@app/components/Toast.jsx'
import { useApiForm } from '@app/lib/form.js'
import { deleteAccount, signOut, signOutEverywhere } from './auth/actions.js'
import { PasswordField } from './auth/parts.jsx'

export function SignOut({ everywhere }) {
  const toast = useToast()
  const leave = useMutation({ mutationFn: everywhere ? signOutEverywhere : signOut, onError: err => toast(err.message, 'warn') })
  return <Button look="secondary" pending={leave.isPending} onClick={() => leave.mutate()}>{everywhere ? 'Sign out on all devices' : 'Sign out'}</Button>
}
export function DeleteAccount({ email, onClose }) {
  const toast = useToast()
  const form = useApiForm({
    schema: z.object({ password: z.string().min(1, 'Enter your password.') }), defaultValues: { password: '' },
    save: input => deleteAccount({ email, password: input.password }), onDone: () => toast('Your account is deleted')
  })
  return (
    <Sheet title="Delete my account" onClose={onClose} onSubmit={form.submit} initialFocus="[name=password]" footer={<Button type="submit" look="dangerSolid" className="flex-1" pending={form.pending}>Delete account</Button>}>
      <div className="space-y-5"><FormError form={form} /><p className="text-muted">This removes your account and every account, transaction, bill and goal in it, for good. It cannot be undone.</p>
        <PasswordField form={form} label="Your password" icon={LockKeyhole} /></div>
    </Sheet>
  )
}
