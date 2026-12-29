// Calendar dates are 'YYYY-MM-DD' strings and months are 'YYYY-MM'.
// Both sort correctly as text and carry no timezone.
const DAY = 86_400_000
const pad = n => String(n).padStart(2, '0')
const toUtc = date => Date.parse(`${date}T00:00:00Z`)
const fromUtc = ms => new Date(ms).toISOString().slice(0, 10)

export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s)) && fromUtc(toUtc(s)) === s
export const isMonth = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s)
export const monthOf = date => date.slice(0, 7)
export const dayOf = date => Number(date.slice(8, 10))
export const addDays = (date, n) => fromUtc(toUtc(date) + n * DAY)
export const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY)

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + n
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${pad((index % 12) + 1)}`
}
export const monthsBetween = (a, b) => {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am)
}
export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
// Clamps to month end. The original day is kept by the caller, so March is not shifted by February.
export const dateInMonth = (month, day) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`
export const monthStart = month => `${month}-01`
export const monthEnd = month => dateInMonth(month, 31)

// Always strictly after today: on payday itself, the next one is a month away.
export function nextPayday(today, day) {
  const current = dateInMonth(monthOf(today), day)
  return current > today ? current : dateInMonth(addMonths(monthOf(today), 1), day)
}

export function localParts(instant, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).formatToParts(instant).map(p => [p.type, p.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}:${parts.second}` }
}
export const localDate = (instant, timeZone) => localParts(instant, timeZone).date

export function toInstant(date, time, timeZone) {
  const wall = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`)
  const offset = at => {
    const p = localParts(new Date(at), timeZone)
    return Date.parse(`${p.date}T${p.time}Z`) - at
  }
  // The second pass settles times that sit next to a daylight-saving change.
  const first = wall - offset(wall)
  return new Date(wall - offset(first))
}
