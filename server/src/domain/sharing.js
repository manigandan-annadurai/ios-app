// Splitting one payment with other people. The full amount leaves the account, only your own share counts as spending,
// and the rest is owed to you until it is paid back.
import { formatInr, sum } from './money.js'

const idOf = row => String(row._id ?? row.id)
export const sharedTotal = shares => sum((shares ?? []).map(s => s.amountPaise))

// Each check returns { field, message } when something is wrong. paidOf maps a share id to what was paid back.
export function sharesProblem({ shares, previous = [], paidOf = new Map(), amountPaise, refundedPaise = 0 }) {
  const known = new Set(previous.map(idOf))
  if (shares.some(s => s.id && !known.has(s.id))) return { field: 'shares', message: 'That person is not part of this expense.' }
  for (const old of previous) {
    const paid = paidOf.get(idOf(old)) ?? 0
    const now = shares.find(s => s.id === idOf(old))?.amountPaise ?? 0
    if (now < paid) return { field: 'shares', message: `${old.name} already paid back ${formatInr(paid)}. Keep at least that much, or delete the payment first.` }
  }
  if (shares.length && amountPaise - sharedTotal(shares) < refundedPaise) return { field: 'shares', message: `${formatInr(refundedPaise)} of your share was already refunded. Keep at least that much for yourself.` }
  return null
}
export function paybackProblem({ expense, share, amountPaise, date, paidPaise }) {
  if (!expense || !share) return { field: 'shareId', message: 'Choose who paid you back.' }
  if (date < expense.localDate) return { field: 'date', message: 'They cannot pay you back before the expense.' }
  const left = share.amountPaise - paidPaise
  if (amountPaise > left) return { field: 'amountPaise', message: left > 0 ? `${share.name} only owes ${formatInr(left)} for this.` : `${share.name} has already paid this back.` }
  return null
}
// expenses have shares. paidOf maps a share id to what was paid back. People are matched by name.
export function describeOwed({ expenses, paidOf }) {
  const people = new Map()
  for (const e of expenses) for (const s of e.shares) {
    const paidPaise = paidOf.get(idOf(s)) ?? 0
    const remainingPaise = s.amountPaise - paidPaise
    if (remainingPaise <= 0) continue
    const key = s.name.trim().toLocaleLowerCase('en-IN')
    const person = people.get(key) ?? { name: s.name, remainingPaise: 0, items: [] }
    person.remainingPaise += remainingPaise
    person.items.push({ transactionId: idOf(e), shareId: idOf(s), merchant: e.merchant, categoryId: e.categoryId && String(e.categoryId), localDate: e.localDate, amountPaise: s.amountPaise, paidPaise, remainingPaise })
    people.set(key, person)
  }
  const list = [...people.values()].sort((a, b) => b.remainingPaise - a.remainingPaise || a.name.localeCompare(b.name))
  return { totalPaise: sum(list.map(p => p.remainingPaise)), people: list }
}
