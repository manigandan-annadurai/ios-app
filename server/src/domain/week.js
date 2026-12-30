// Weeks run Monday to Sunday. The week in progress is compared with the same days of the week before.
import { addDays } from './dates.js'
import { formatInr, sum } from './money.js'

export function weekPeriods(today) {
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
  const shifted = (from, to) => ({ from, to, previousFrom: addDays(from, -7), previousTo: addDays(to, -7) })
  return { current: shifted(monday, today), last: shifted(addDays(monday, -7), addDays(monday, -1)) }
}
// now and before are Maps of date to net spending. Days still to come have no figure for this week.
export function describeDays({ today, now, before }) {
  const { from } = weekPeriods(today).current
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i)
    return { date, spentPaise: date > today ? null : now.get(date) ?? 0, previousPaise: before.get(addDays(date, -7)) ?? 0 }
  })
}
// One month by day, for the calendar. spent is a Map of date to net spending, came a Map of date to money received.
export function describeCalendar({ month, spent, came }) {
  const days = [...new Set([...spent.keys(), ...came.keys()])].sort().map(date => ({ date, spentPaise: spent.get(date) ?? 0, inPaise: came.get(date) ?? 0 }))
  return { month, days, spentPaise: sum(days.map(d => d.spentPaise)) }
}
// now and before are [{ categoryId, netPaise }], largest first.
export function describeWeek({ period, live, now, before, categories }) {
  const spentPaise = sum(now.map(r => r.netPaise))
  const previousPaise = sum(before.map(r => r.netPaise))
  const against = live ? period.from === period.to ? 'last Monday' : 'the same days last week' : 'the week before'
  const diff = spentPaise - previousPaise
  const parts = []
  if (!now.length) parts.push(live ? 'You have not spent anything yet.' : 'You did not spend anything.')
  else if (!before.length) parts.push(`You spent ${formatInr(spentPaise)}.`)
  else parts.push(`You spent ${formatInr(spentPaise)}, ${diff === 0 ? `the same as ${against}` : `${formatInr(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${against}`}.`)
  const top = now[0]
  const name = top && categories.find(c => String(c._id ?? c.id) === String(top.categoryId))?.name
  if (name && now.length > 1 && top.netPaise > 0) parts.push(`${name} was the largest part, at ${formatInr(top.netPaise)}.`)
  else if (name && top.netPaise > 0) parts.push(`All of it was ${name}.`)
  return { from: period.from, to: period.to, spentPaise, previousPaise, hasPrevious: before.length > 0, text: parts.join(' ') }
}
