const pad = n => String(n).padStart(2, '0')
const utc = date => new Date(`${date}T00:00:00Z`)
const show = options => { const f = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }); return date => f.format(utc(date)) }
const DAY = 86_400_000

export const todayIn = (timeZone, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
export const monthOf = date => date.slice(0, 7)
export const shiftMonth = (month, n) => { const [y, m] = month.split('-').map(Number); const i = y * 12 + m - 1 + n; return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}` }
export const lastDay = month => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate() }
export const monthRange = month => ({ from: `${month}-01`, to: `${month}-${pad(lastDay(month))}` })
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY)

export const formatDate = show({ day: 'numeric', month: 'short' })
export const formatFullDate = show({ day: 'numeric', month: 'short', year: 'numeric' })
export const formatDay = show({ weekday: 'short', day: 'numeric', month: 'short' })
const longMonth = show({ month: 'long', year: 'numeric' })
const shortMonthName = show({ month: 'short' })
export const formatMonth = month => longMonth(`${month}-01`)
export const formatShortMonth = month => shortMonthName(`${month}-01`)

export const lateText = (date, today) => { const n = daysBetween(date, today); return `${n} ${n === 1 ? 'day' : 'days'} late` }
export function dueText(date, today) {
  const n = daysBetween(today, date)
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  if (n > 1) return `Due in ${n} days`
  return `Overdue by ${-n} ${n === -1 ? 'day' : 'days'}`
}
export const ordinal = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
