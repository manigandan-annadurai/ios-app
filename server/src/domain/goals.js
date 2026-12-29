import { monthOf, monthsBetween } from './dates.js'

export function goalPlan({ targetPaise, targetDate, savedPaise, today }) {
  const remainingPaise = Math.max(0, targetPaise - savedPaise)
  if (remainingPaise === 0) return { status: 'reached', remainingPaise, monthsLeft: 0, monthlyPaise: 0 }
  if (!targetDate) return { status: 'no_date', remainingPaise, monthsLeft: null, monthlyPaise: null }
  if (targetDate < today) return { status: 'past_due', remainingPaise, monthsLeft: 0, monthlyPaise: null }
  const monthsLeft = Math.max(1, monthsBetween(monthOf(today), monthOf(targetDate)))
  return { status: 'on_track', remainingPaise, monthsLeft, monthlyPaise: Math.ceil(remainingPaise / monthsLeft) }
}
