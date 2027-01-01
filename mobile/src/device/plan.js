// Works out what to remind about and what the widget shows. No device calls here, so it can be tested on its own.
import { addDays, addMonths, monthOf, monthStart } from '@domain/dates.js'
import { brand } from '@app/config/brand.js'
import { formatDay, formatMonth, daysBetween } from '@app/lib/dates.js'
import { formatMoney } from '@app/lib/money.js'

export const DEFAULTS = { bills: false, daysBefore: 1, meals: false, mealsOff: [], breakfast: '09:30', lunch: '14:00', dinner: '21:00', weekly: false, monthly: false, backup: true }
export const readPreferences = text => { try { return { ...DEFAULTS, ...JSON.parse(text) } } catch { return DEFAULTS } }

const HOUR = 9
const LIMIT = 60 // iOS keeps 64 waiting notifications and silently drops the rest
const at = (date, minutes = HOUR * 60) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 0, minutes) }
const when = days => days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`

export const MEALS = ['breakfast', 'lunch', 'dinner']
const MEAL_DAYS = 7 // planned again whenever the app is open, so they stop a week after it was last used
const minutes = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
export const isDining = category => category.kind === 'expense' && category.icon === 'utensils' // the name can be changed
export const mealId = (date, meal) => 1000 + Number(date.slice(5).replace('-', '')) * 10 + MEALS.indexOf(meal)
// Which meals a dining expense was for. A meal in its note or merchant decides, otherwise the reminder nearest to when it was added. Before 4 am it is nobody's breakfast.
export function mealsOf({ note, merchant, createdAt }, preferences) {
  const named = MEALS.filter(meal => new RegExp(`\\b${meal}\\b`, 'i').test(`${note} ${merchant}`))
  if (named.length) return named
  const added = new Date(createdAt), time = added.getHours() * 60 + added.getMinutes()
  if (time < 240) return []
  return [MEALS.reduce((best, meal) => Math.abs(minutes(preferences[meal]) - time) < Math.abs(minutes(preferences[best]) - time) ? meal : best)]
}
export const mealsAdded = ({ preferences, dining }) => new Set(dining.flatMap(t => mealsOf(t, preferences)))
function planMeals({ preferences, dining, today }) {
  if (!preferences.meals) return []
  const added = mealsAdded({ preferences, dining })
  return Array.from({ length: MEAL_DAYS }, (_, i) => addDays(today, i)).flatMap(date => MEALS.filter(meal => !preferences.mealsOff.includes(meal) && !(date === today && added.has(meal))).map(meal => ({
    id: mealId(date, meal), at: at(date, minutes(preferences[meal])), path: '/overview', meal, date, title: `Add your ${meal} payment?`, body: `Nothing is added for ${meal} yet. Skip it if you did not pay for one.`
  })))
}
// What the Add screen starts with after a meal reminder.
export const mealPreset = ({ meal, date }, categories) => ({ type: 'expense', categoryId: categories.find(c => isDining(c) && !c.archived)?.id ?? '', note: meal[0].toUpperCase() + meal.slice(1), date })

// 30 days after the last backup, or after setup if there has never been one. "Later" moves it. since is the day setup was finished.
export function backupDue({ preferences, since }) {
  const start = preferences.lastBackup ?? since
  if (!preferences.backup || !start) return null
  const due = addDays(start, 30)
  return preferences.backupLater > due ? preferences.backupLater : due
}
export function planReminders({ preferences, obligations, today, now, hideAmounts, since, dining = [] }) {
  const list = []
  const meals = planMeals({ preferences, dining, today }).filter(r => r.at > now)
  if (preferences.bills) {
    for (const o of obligations) {
      const name = o.kind === 'statement' ? `${o.name} payment` : o.name
      for (const days of new Set([preferences.daysBefore, 0])) {
        const due = `${when(days)}${days ? `, ${formatDay(o.dueDate)}` : ''}`
        list.push({
          date: addDays(o.dueDate, -days), path: '/bills', title: `${name} is due ${when(days)}`,
          body: `${hideAmounts ? 'The payment' : formatMoney(o.remainingPaise)} ${o.viaCard ? 'will be charged to your card' : 'is due'} ${due}.`
        })
      }
    }
  }
  if (preferences.weekly) {
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
    const monday = addDays(today, (8 - weekday) % 7)
    for (let i = 0; i < 6; i++) list.push({ date: addDays(monday, i * 7), path: '/overview', title: `Your week in ${brand.name}`, body: 'See what you spent last week and how it compares.' })
  }
  if (preferences.monthly) {
    for (let i = 1; i <= 2; i++) { const month = addMonths(monthOf(today), i); list.push({ date: monthStart(month), path: '/summary', title: `Your ${formatMonth(addMonths(month, -1)).split(' ')[0]} summary is ready`, body: 'See what came in, what went out and how it compares.' }) }
  }
  const backup = backupDue({ preferences, since })
  // Planned again each time the app is open, so a late one only appears if the app stays closed.
  if (backup) list.push({ date: backup > today ? backup : addDays(today, 1), path: '/settings', title: 'Time to save a backup', body: 'Keep a copy of your records, so you can bring them back if you lose this phone.' })
  const others = list.map(({ date, ...r }) => ({ ...r, at: at(date) })).filter(r => r.at > now).sort((a, b) => a.at - b.at).slice(0, LIMIT - meals.length).map((r, i) => ({ id: i + 1, ...r }))
  return [...others, ...meals]
}

export function widgetFigures({ position, hideAmounts }) {
  const money = paise => hideAmounts ? '₹••••' : formatMoney(paise)
  if (position.status === 'needs_payday') return { title: 'Cash and savings', amount: money(position.liquidPaise), note: 'Set a payday to see what is free' }
  const days = daysBetween(position.today, position.payday)
  return { title: 'Available until payday', amount: money(position.availablePaise), note: `Payday ${formatDay(position.payday)}${days === 1 ? ', tomorrow' : ''}`, expires: position.payday }
}
