import { useQuery } from '@tanstack/react-query'
import { api } from './api.js'

export const useAccounts = () => useQuery({ queryKey: ['accounts'], queryFn: () => api.get('/accounts') })
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api.get('/categories') })
export const useApi = (path, options) => useQuery({ queryKey: [path], queryFn: ({ signal }) => api.get(path, signal), ...options })
// Names for ids. Rows keep working while the lists load.
export function useNames() {
  const accounts = useAccounts().data ?? []
  const categories = useCategories().data ?? []
  return { accounts, categories, account: id => accounts.find(a => a.id === id), category: id => categories.find(c => c.id === id) }
}
