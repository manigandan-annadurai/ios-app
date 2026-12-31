import { Plus, X } from 'lucide-react'
import { useRef } from 'react'
import { useWatch } from 'react-hook-form'
import { Button } from '@app/components/Button.jsx'
import { TextField } from '@app/components/Field.jsx'
import { upiProblem } from '@app/lib/upi.js'

export function UpiIds({ form, others }) {
  const ids = useWatch({ control: form.control, name: 'upiIds' })
  const box = useRef(null)
  const change = next => form.setValue('upiIds', next, { shouldDirty: true })
  const input = () => box.current?.querySelector('input')
  const add = () => {
    const text = form.getValues('upiDraft').trim()
    const problem = upiProblem(text, ids, others)
    if (problem) form.setError('upiDraft', { message: problem }, { shouldFocus: true })
    else { change([...ids, text]); form.setValue('upiDraft', ''); form.clearErrors('upiDraft'); input()?.focus() }
  }
  return (
    <section aria-label="UPI IDs of this bank" ref={box}>
      <div className="flex items-baseline justify-between gap-3 border-b pb-2"><h3 className="font-bold">UPI IDs of this bank</h3>{ids.length > 0 && <span className="text-sm text-muted">{ids.length} added</span>}</div>
      <ul className="divide-y border-b empty:hidden">{ids.map((id, i) => (
        <li key={id} className="flex min-h-12 items-center gap-2">
          <span className="min-w-0 flex-1 py-2 break-all">{id}</span>
          {i === 0 ? <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[13px] font-semibold text-brand">Main</span>
            : <button type="button" className="link min-h-11 shrink-0 px-1 text-sm" aria-label={`Make ${id} the main one`} onClick={() => change([id, ...ids.filter(x => x !== id)])}>Make main</button>}
          <button type="button" className="grid size-11 shrink-0 place-items-center text-muted" aria-label={`Remove ${id}`} onClick={() => { change(ids.filter(x => x !== id)); input()?.focus({ preventScroll: true }) }}><X className="size-[18px]" aria-hidden="true" /></button>
        </li>
      ))}</ul>
      <div className="mt-4 flex items-start gap-2.5">
        <TextField form={form} name="upiDraft" label="Add a UPI ID" placeholder="name@okbank" className="flex-1" inputProps={{ inputMode: 'email', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, enterKeyHint: 'done', onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); add() } } }} />
        <Button look="secondary" icon={Plus} className="mt-[26px]" onClick={add}>Add</Button>
      </div>
      <p className="mt-2 text-sm text-muted">Google Pay lists them under each of your bank accounts. The main one also receives transfers from your other banks. Never enter your UPI PIN here.</p>
    </section>
  )
}
