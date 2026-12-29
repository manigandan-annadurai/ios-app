import { Check } from 'lucide-react'
import { createContext, useCallback, useContext, useRef, useState } from 'react'

const ToastContext = createContext(() => {})
export const useToast = () => useContext(ToastContext)
export function ToastProvider({ children }) {
  const [message, setMessage] = useState(null)
  const timer = useRef()
  const show = useCallback(text => { clearTimeout(timer.current); setMessage(text); timer.current = setTimeout(() => setMessage(null), 4000) }, [])
  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center md:bottom-8">
        {message && <p className="flex items-center gap-2 rounded-card bg-ink px-4 py-3 text-sm font-semibold text-canvas shadow-float"><Check className="size-4" aria-hidden="true" />{message}</p>}
      </div>
    </ToastContext>
  )
}
