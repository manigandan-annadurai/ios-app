import { monthOf, monthsBetween } from './dates.js'

// Each name has an icon in client/src/features/goals/GoalPicture.jsx. Colours are the five chart colours, 1 to 5.
export const GOAL_PICTURES = ['target', 'shield', 'plane', 'phone', 'gem', 'home', 'car', 'bike', 'studies', 'laptop', 'family', 'gift', 'baby', 'health', 'furniture']
export const GOAL_COLOURS = 5

export function goalPlan({ targetPaise, targetDate, savedPaise, today }) {
  const remainingPaise = Math.max(0, targetPaise - savedPaise)
  if (remainingPaise === 0) return { status: 'reached', remainingPaise, monthsLeft: 0, monthlyPaise: 0 }
  if (!targetDate) return { status: 'no_date', remainingPaise, monthsLeft: null, monthlyPaise: null }
  if (targetDate < today) return { status: 'past_due', remainingPaise, monthsLeft: 0, monthlyPaise: null }
  const monthsLeft = Math.max(1, monthsBetween(monthOf(today), monthOf(targetDate)))
  return { status: 'on_track', remainingPaise, monthsLeft, monthlyPaise: Math.ceil(remainingPaise / monthsLeft) }
}
