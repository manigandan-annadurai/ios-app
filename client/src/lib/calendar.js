import { lastDay } from './dates.js'

// Weeks from Monday to Sunday. Squares before the 1st and after the last day are null.
export function calendarWeeks(month) {
  const before = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7
  const cells = [...Array(before).fill(null), ...Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}
// Splits the days with spending into three equal groups, so one very large day does not make all the others look alike.
export function shadeOf(amounts) {
  const spent = amounts.filter(n => n > 0).sort((a, b) => a - b)
  return paise => paise > 0 ? Math.min(3, Math.floor(spent.filter(n => n < paise).length / spent.length * 3) + 1) : 0
}
