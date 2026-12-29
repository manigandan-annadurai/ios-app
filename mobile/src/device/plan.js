// Works out what to remind about and what the widget shows. No device calls here, so it can be tested on its own.
import { addDays } from '@domain/dates.js'
import { formatDay, daysBetween } from '@app/lib/dates.js'
import { formatMoney } from '@app/lib/money.js'

export const DEFAULTS = { bills: false, daysBefore: 1, weekly: false }
export const readPreferences = text => { try { return { ...DEFAULTS, ...JSON.parse(text) } } catch { return DEFAULTS } }

const HOUR = 9
const LIMIT = 60 // iOS keeps 64 waiting notifications and silently drops the rest
const at = date => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, HOUR) }
const when = days => days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`

export function planReminders({ preferences, obligations, today, now, hideAmounts }) {
  const list = []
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
    for (let i = 0; i < 6; i++) list.push({ date: addDays(monday, i * 7), path: '/overview', title: 'Your week in MG Wallet', body: 'See what you spent last week and how it compares.' })
  }
  return list.map(({ date, ...r }) => ({ ...r, at: at(date) })).filter(r => r.at > now).sort((a, b) => a.at - b.at).slice(0, LIMIT).map((r, i) => ({ id: i + 1, ...r }))
}

export function widgetFigures({ position, hideAmounts }) {
  const money = paise => hideAmounts ? '₹••••' : formatMoney(paise)
  if (position.status === 'needs_payday') return { title: 'Cash and savings', amount: money(position.liquidPaise), note: 'Set a payday to see what is free' }
  const days = daysBetween(position.today, position.payday)
  return { title: 'Available until payday', amount: money(position.availablePaise), note: `Payday ${formatDay(position.payday)}${days === 1 ? ', tomorrow' : ''}`, expires: position.payday }
}
