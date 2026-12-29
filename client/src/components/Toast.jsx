import { Check, TriangleAlert } from 'lucide-react'
import { createContext, useCallback, useContext, useState } from 'react'

const ToastContext = createContext(() => {})
// toast('Saved') confirms something. toast('...', 'warn') adds a warning that stays longer.
export const useToast = () => useContext(ToastContext)
let next = 0
export function ToastProvider({ children }) {
  const [messages, setMessages] = useState([])
  const show = useCallback((text, tone = 'ok') => {
    const id = ++next
    // One of each kind at a time, so a warning never hides the confirmation before it.
    setMessages(old => [...old.filter(m => m.tone !== tone), { id, text, tone }])
    setTimeout(() => setMessages(old => old.filter(m => m.id !== id)), tone === 'warn' ? 8000 : 4000)
  }, [])
  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 md:bottom-8">
        {messages.map(m => { const Icon = m.tone === 'warn' ? TriangleAlert : Check; return <p key={m.id} className={`flex items-center gap-2 rounded-card px-4 py-3 text-sm font-semibold shadow-float ${m.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-ink text-canvas'}`}><Icon className="size-4 shrink-0" aria-hidden="true" />{m.text}</p> })}
      </div>
    </ToastContext>
  )
}
