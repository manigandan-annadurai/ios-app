import { createContext, useCallback, useContext, useState } from 'react'
import { useToast } from '../../components/Toast.jsx'
import { TransactionSheet } from './TransactionSheet.jsx'

const EntryContext = createContext(() => {})
// openEntry() adds, openEntry({ transaction }) edits, openEntry({ preset }) starts part-filled.
export const useEntry = () => useContext(EntryContext)
export function EntryProvider({ children }) {
  const [entry, setEntry] = useState(null)
  const toast = useToast()
  const open = useCallback((options = {}) => setEntry({ options, id: Date.now() }), [])
  return (
    <EntryContext value={open}>
      {children}
      {entry && <TransactionSheet key={entry.id} {...entry.options} open={open} onClose={() => setEntry(null)} onSaved={text => { setEntry(null); toast(text) }} />}
    </EntryContext>
  )
}
