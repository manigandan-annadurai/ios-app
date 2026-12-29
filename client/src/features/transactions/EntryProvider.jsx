import { createContext, useCallback, useContext, useState } from 'react'
import { useToast } from '../../components/Toast.jsx'
import { BudgetWatch } from '../budgets/BudgetWatch.jsx'
import { TransactionSheet } from './TransactionSheet.jsx'

const EntryContext = createContext(() => {})
// openEntry() adds, openEntry({ transaction }) edits, openEntry({ preset }) starts part-filled.
// keepOpen leaves an entry that is already being filled in as it is.
export const useEntry = () => useContext(EntryContext)
export function EntryProvider({ children }) {
  const [entry, setEntry] = useState(null)
  const toast = useToast()
  const open = useCallback(({ keepOpen, ...options } = {}) => setEntry(now => keepOpen && now ? now : { options, id: Date.now() }), [])
  return (
    <EntryContext value={open}>
      {children}
      <BudgetWatch />
      {entry && <TransactionSheet key={entry.id} {...entry.options} open={open} onClose={() => setEntry(null)} onSaved={(text, moment) => { setEntry(null); toast(text, 'ok', moment) }} />}
    </EntryContext>
  )
}
