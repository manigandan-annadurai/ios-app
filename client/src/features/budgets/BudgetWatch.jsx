import { useEffect, useRef } from 'react'
import { useToast } from '../../components/Toast.jsx'
import { useApi, useNames } from '../../lib/queries.js'

const RANK = { ok: 0, near: 1, reached: 2, over: 3 }
// Warns once when something you record takes a category to 80% of its budget, to the limit, or past it.
export function BudgetWatch() {
  const { data } = useApi('/budgets')
  const names = useNames()
  const toast = useToast()
  const seen = useRef(null)
  useEffect(() => {
    if (!data) return
    const before = seen.current
    seen.current = data
    if (before?.month !== data.month) return
    for (const b of data.items) {
      const old = before.items.find(x => x.id === b.id)
      if (!old || old.limitPaise !== b.limitPaise || RANK[b.status] <= RANK[old.status]) continue
      const name = names.category(b.categoryId)?.name ?? 'A category'
      toast(b.status === 'near' ? `${name} has reached ${Math.floor(b.spentPaise / b.limitPaise * 100)}% of its budget` : b.status === 'reached' ? `${name} has used all of its budget` : `${name} is over its budget`, 'warn')
    }
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
