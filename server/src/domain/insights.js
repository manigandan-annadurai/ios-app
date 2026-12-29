import { formatInr } from './money.js'

// `current` and `previous` cover the same number of days. Each item: { name, categoryId, currentPaise, previousPaise }.
export function buildInsights({ categories, totals, period, limit = 4 }) {
  const { previousLabel, hasPrevious } = period
  if (!hasPrevious) {
    return totals.currentPaise > 0
      ? [{ tone: 'neutral', text: `There is no spending recorded for ${previousLabel}, so there is nothing to compare yet.` }]
      : []
  }
  const describe = (name, now, before, categoryId) => {
    const diff = now - before
    if (diff === 0) return null
    if (before <= 0) return { categoryId, size: Math.abs(diff), tone: 'up', text: `${name} is ${formatInr(now)}. There was no net spending on it in ${previousLabel}.` }
    const up = diff > 0
    return { categoryId, size: Math.abs(diff), tone: up ? 'up' : 'down', text: `${name} is ${up ? 'up' : 'down'} ${formatInr(Math.abs(diff))} compared with ${previousLabel}.` }
  }
  const total = describe('Total net spending', totals.currentPaise, totals.previousPaise)
  const rest = categories.map(c => describe(c.name, c.currentPaise, c.previousPaise, c.categoryId)).filter(Boolean).sort((a, b) => b.size - a.size)
  return [total, ...rest].filter(Boolean).slice(0, limit).map(({ size, ...item }) => item)
}
