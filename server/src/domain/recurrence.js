import { addMonths, dateInMonth, monthsBetween } from './dates.js'

// Every occurrence is computed from the original day, so clamping never drifts.
export function schedule({ firstMonth, dayOfMonth, intervalMonths = 1, instalments = null, endMonth = null }, throughDate) {
  const result = []
  const last = monthsBetween(firstMonth, throughDate.slice(0, 7))
  for (let n = 0; n * intervalMonths <= last; n++) {
    if (instalments && n >= instalments) break
    const period = addMonths(firstMonth, n * intervalMonths)
    if (endMonth && period > endMonth) break
    const dueDate = dateInMonth(period, dayOfMonth)
    if (dueDate > throughDate) break
    result.push({ period, dueDate, number: n + 1 })
  }
  return result
}
