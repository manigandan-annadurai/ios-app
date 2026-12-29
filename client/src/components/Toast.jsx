import { Check, TriangleAlert } from 'lucide-react'
import { SavedMoment } from './SavedMoment.jsx'
import { createContext, useCallback, useContext, useState } from 'react'

const ToastContext = createContext(() => {})
// toast('Saved') confirms something. A moment shows it large for a second, with the amount.
// toast('...', 'warn') adds a warning that stays longer.
const STAY = { ok: 4000, warn: 8000 }
const MOMENT = 1700
export const useToast = () => useContext(ToastContext)
let next = 0
export function ToastProvider({ children }) {
  const [messages, setMessages] = useState([])
  const show = useCallback((text, tone = 'ok', moment) => {
    const id = ++next
    const stay = moment ? MOMENT : STAY[tone]
    // One of each kind at a time, so a warning never hides the confirmation before it.
    setMessages(old => [...old.filter(m => m.tone !== tone), { id, text, tone, moment, stay }])
    setTimeout(() => setMessages(old => old.filter(m => m.id !== id)), stay)
  }, [])
  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 md:bottom-8">
        {messages.map(m => { if (m.moment) return <SavedMoment key={m.id} {...m} />; const Icon = m.tone === 'warn' ? TriangleAlert : Check; return <p key={m.id} style={{ '--stay': `${m.stay - 200}ms` }} className={`toast flex items-center gap-2 rounded-card px-4 py-3 text-sm font-semibold shadow-float ${m.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-ink text-canvas'}`}><Icon className="pop size-4 shrink-0" aria-hidden="true" />{m.text}</p> })}
      </div>
    </ToastContext>
  )
}
