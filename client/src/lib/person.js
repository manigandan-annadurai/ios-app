// The phone app starts with this name, because it has no sign-up. It means that nobody has told us theirs yet.
const PLACEHOLDER = 'Me'
export const hasName = user => user.name !== PLACEHOLDER

// Morning from 5, afternoon from 12, evening from 5 pm, night from 9 pm until the next morning.
export function partOfDay(timeZone, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now))
  return hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night'
}
