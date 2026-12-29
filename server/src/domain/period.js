import { addMonths, dateInMonth, dayOf, daysInMonth, monthEnd, monthOf, monthStart } from './dates.js'
import { buildInsights } from './insights.js'
import { sum } from './money.js'

const label = month => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
// Matches the days elapsed this month with the same days last month. A finished month compares in full.
export function comparisonPeriod(month, today) {
  const previous = addMonths(month, -1)
  const live = month === monthOf(today)
  const days = live ? dayOf(today) : daysInMonth(month)
  const to = live ? today : monthEnd(month)
  const previousTo = live ? dateInMonth(previous, days) : monthEnd(previous)
  const previousLabel = !live ? label(previous) : days === 1 ? 'the first day of last month' : `the first ${dayOf(previousTo)} days of last month`
  return { month, live, days, from: monthStart(month), to, previousFrom: monthStart(previous), previousTo, previousLabel }
}
// `now` and `before` are [{ categoryId, netPaise }] for the two halves of the period.
export function compareCategories({ now, before, categories, period }) {
  const byId = new Map(categories.map(c => [String(c._id ?? c.id), c]))
  const amounts = rows => new Map(rows.map(r => [String(r.categoryId), r.netPaise]))
  const [current, previous] = [amounts(now), amounts(before)]
  const rows = [...new Set([...current.keys(), ...previous.keys()])].map(id => ({
    categoryId: id, name: byId.get(id)?.name ?? 'Deleted category', icon: byId.get(id)?.icon ?? 'tag', currentPaise: current.get(id) ?? 0, previousPaise: previous.get(id) ?? 0
  })).sort((a, b) => b.currentPaise - a.currentPaise || b.previousPaise - a.previousPaise)
  const totals = { currentPaise: sum(rows.map(r => r.currentPaise)), previousPaise: sum(rows.map(r => r.previousPaise)) }
  const full = { ...period, hasPrevious: before.length > 0 }
  return { period: full, totals, categories: rows, insights: buildInsights({ categories: rows, totals, period: full }) }
}
// `now` and `before` map a date to its net spending.
export function cumulative({ now, before, period }) {
  const previousMonth = monthOf(period.previousFrom)
  let current = 0
  let previous = 0
  return Array.from({ length: daysInMonth(period.month) }, (_, i) => {
    const day = String(i + 1).padStart(2, '0')
    const date = `${period.month}-${day}`
    const old = `${previousMonth}-${day}`
    current += now.get(date) ?? 0
    previous += before.get(old) ?? 0
    return { day: i + 1, date, currentPaise: date <= period.to ? current : null, previousPaise: old <= period.previousTo ? previous : null }
  })
}
