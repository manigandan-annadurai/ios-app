import { Moon, Sun, Sunrise, Sunset } from 'lucide-react'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Button } from '../../components/Button.jsx'
import { FormError, TextField } from '../../components/Field.jsx'
import { Sheet } from '../../components/Sheet.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { useApiForm } from '../../lib/form.js'
import { hasName, partOfDay } from '../../lib/person.js'
import { useSession } from '../../lib/session.jsx'

export const personName = z.string().trim().min(1, 'Enter a name.').max(60, 'Use up to 60 characters.')
const ICONS = { morning: Sunrise, afternoon: Sun, evening: Sunset, night: Moon }

// The app can stay open for days, so the greeting follows the clock.
export function usePartOfDay(timeZone) {
  const [part, setPart] = useState(() => partOfDay(timeZone))
  useEffect(() => {
    const update = () => setPart(partOfDay(timeZone))
    update()
    const timer = setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update) }
  }, [timeZone])
  return part
}
function NameSheet({ onClose }) {
  const { setUser } = useSession()
  const toast = useToast()
  const form = useApiForm({
    schema: z.object({ name: personName }), defaultValues: { name: '' },
    save: input => api.patch('/me', input), onDone: next => { setUser(next); toast('Name saved'); onClose() }
  })
  return (
    <Sheet title="Your name" onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=name]" footer={<Button type="submit" className="flex-1" pending={form.pending}>Save name</Button>}>
      <div className="space-y-5"><FormError form={form} /><TextField form={form} name="name" label="What should we call you?" autoComplete="given-name" hint="You can change this in Settings." /></div>
    </Sheet>
  )
}
export function Greeting({ action }) {
  const { user } = useSession()
  const part = usePartOfDay(user.timezone)
  const [asking, setAsking] = useState(false)
  const Icon = ICONS[part]
  const named = hasName(user)
  return (
    <div className="flex items-center gap-3">
      <span data-greeting-icon className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-soft text-brand max-[374px]:hidden" aria-hidden="true"><Icon key={part} className="sun-up size-[22px]" strokeWidth={1.8} /></span>
      <div className="min-w-0 flex-1">
        <p data-testid="greeting"><span className="block text-sm whitespace-nowrap text-muted">Good {part}{named && ', '}</span>{named && <span key={user.name} className="reveal block truncate text-xl leading-tight font-bold tracking-tight">{user.name}</span>}</p>
        {!named && <button type="button" onClick={() => setAsking(true)} className="link min-h-7 text-left whitespace-nowrap">Add your name</button>}
      </div>
      {action}
      {asking && <NameSheet onClose={() => setAsking(false)} />}
    </div>
  )
}
