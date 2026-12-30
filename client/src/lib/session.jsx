import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import { api } from './api.js'
import { todayIn } from './dates.js'
import { formatMoney } from './money.js'

const SessionContext = createContext(null)
export const useSession = () => useContext(SessionContext)
export const useToday = () => todayIn(useSession().user.timezone)

export function applyTheme(theme) {
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  localStorage.setItem('theme', theme) // a display preference only, so the next load does not flash
}

export function SessionProvider({ children }) {
  const client = useQueryClient()
  const session = useQuery({ queryKey: ['session'], queryFn: () => api.get('/auth/session'), staleTime: Infinity, refetchOnWindowFocus: false })
  const user = session.data?.user ?? null

  // Drops the previous person's data but keeps the session query, which this component is watching.
  const enter = useCallback(data => {
    client.setQueryData(['session'], data)
    client.removeQueries({ predicate: q => q.queryKey[0] !== 'session' })
  }, [client])
  const setUser = useCallback(next => client.setQueryData(['session'], old => ({ ...old, user: next })), [client])
  useEffect(() => {
    const end = () => enter({ user: null })
    window.addEventListener('session-ended', end)
    return () => window.removeEventListener('session-ended', end)
  }, [enter])

  const theme = user?.theme
  useEffect(() => {
    if (!theme) return
    applyTheme(theme)
    const media = matchMedia('(prefers-color-scheme: dark)')
    const update = () => applyTheme(theme)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [theme])

  const large = user?.largeAmounts ?? false
  useEffect(() => { document.documentElement.dataset.amounts = large ? 'large' : 'normal' }, [large])

  const { mutate: setPreference } = useMutation({
    mutationFn: change => api.patch('/me', change),
    onMutate: change => { const before = client.getQueryData(['session']); setUser({ ...before.user, ...change }); return before },
    onError: (_e, _c, before) => client.setQueryData(['session'], before),
    onSuccess: setUser
  })
  const value = useMemo(() => ({ user, status: session.status, error: session.error, retry: session.refetch, enter, setUser, setPreference }), [user, session.status, session.error, session.refetch, enter, setUser, setPreference])
  return <SessionContext value={value}>{children}</SessionContext>
}

export const HIDDEN = '₹••••'
export function useMoney() {
  const hidden = useSession()?.user?.hideAmounts ?? false
  return useMemo(() => ({
    hidden, money: paise => hidden ? HIDDEN : formatMoney(paise), sentence: text => hidden ? text.replace(/₹[\d,]+(\.\d+)?/g, HIDDEN) : text
  }), [hidden])
}
