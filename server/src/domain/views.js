// Turns stored records into what the screens show. Shared by the MongoDB API and the on-device iOS ledger.
import { daysBetween, nextPayday } from './dates.js'
import { goalPlan } from './goals.js'
import { availability, dailyAllowance, isLiquid, openingBalance, outstandingOf, statementRemaining } from './ledger.js'
import { sum } from './money.js'

const idOf = row => String(row._id ?? row.id)
export const isIncoming = commitment => commitment.kind === 'salary'

export const describeStatement = (statement, repaidPaise) => ({
  ...statement, repaidPaise, remainingPaise: statementRemaining(statement, repaidPaise), minimumRemainingPaise: Math.max(0, statement.minimumDuePaise - repaidPaise)
})
// effects and reserved are Maps keyed by account id.
export function describeAccounts({ accounts, effects, reserved, statements }) {
  const statementOf = new Map(statements.map(s => [String(s.accountId), s]))
  return accounts.map(a => {
    const id = idOf(a)
    const balancePaise = sum([openingBalance(a), effects.get(id) ?? 0])
    if (!isLiquid(a)) {
      const outstandingPaise = outstandingOf(balancePaise)
      return { ...a, balancePaise, outstandingPaise, availableCreditPaise: a.creditLimitPaise - outstandingPaise, statement: statementOf.get(id) ?? null }
    }
    const reservedPaise = reserved.get(id) ?? 0
    return { ...a, balancePaise, reservedPaise, freePaise: balancePaise - reservedPaise }
  })
}
export function liquidTotals(accounts) {
  const liquid = accounts.filter(isLiquid)
  return { liquidPaise: sum(liquid.map(a => a.balancePaise)), reservedPaise: sum(liquid.map(a => a.reservedPaise)) }
}

// paid is a Map of occurrence id to { paid, payments }.
export function describeSchedule({ today, commitments, occurrences, paid, cardIds }) {
  const byId = new Map(commitments.map(c => [idOf(c), c]))
  const cards = new Set(cardIds.map(String))
  const rows = occurrences.filter(o => byId.has(String(o.commitmentId))).map(o => {
    const c = byId.get(String(o.commitmentId))
    const record = paid.get(idOf(o))
    const paidPaise = record?.paid ?? 0
    const remainingPaise = o.skipped ? 0 : Math.max(0, o.amountPaise - paidPaise)
    const status = o.skipped ? 'skipped' : remainingPaise === 0 ? 'paid' : o.dueDate < today ? 'overdue' : paidPaise > 0 ? 'partial' : 'due'
    return {
      ...o, name: c.name, kind: c.kind, incoming: isIncoming(c), categoryId: c.categoryId, accountId: c.accountId, instalments: c.instalments,
      viaCard: cards.has(String(c.accountId)), paidPaise, remainingPaise, status, payments: record?.payments ?? []
    }
  })
  const progressOf = (c, own) => {
    if (!c.instalments) return null
    const settled = own.filter(o => ['paid', 'skipped'].includes(o.status)).length
    const future = c.stoppedOn ? 0 : Math.max(0, c.instalments - own.length)
    return {
      total: c.instalments, paid: own.filter(o => o.status === 'paid').length, remaining: c.stoppedOn ? own.length - settled : c.instalments - settled,
      remainingPaise: sum([...own.map(o => o.remainingPaise), future * c.amountPaise])
    }
  }
  const list = commitments.map(c => {
    const own = rows.filter(r => String(r.commitmentId) === idOf(c))
    return {
      ...c, incoming: isIncoming(c), viaCard: cards.has(String(c.accountId)), progress: progressOf(c, own), hasPayments: own.some(o => o.paidPaise > 0),
      overduePaise: sum(own.filter(o => o.status === 'overdue').map(o => o.remainingPaise)), nextDueDate: own.find(o => o.remainingPaise > 0 && o.dueDate >= today)?.dueDate ?? null
    }
  })
  return { today, commitments: list, occurrences: rows }
}
// Everything still to pay, bills and card statements together, oldest first.
export function describeObligations({ today, occurrences, statements, cards }) {
  const nameOf = new Map(cards.map(c => [idOf(c), c.name]))
  return [
    ...occurrences.filter(o => !o.incoming && o.remainingPaise > 0).map(o => ({
      kind: 'commitment', id: idOf(o), commitmentId: o.commitmentId, name: o.name, categoryId: o.categoryId, detail: o.kind, dueDate: o.dueDate, amountPaise: o.amountPaise, paidPaise: o.paidPaise,
      remainingPaise: o.remainingPaise, viaCard: o.viaCard, overdue: o.dueDate < today, number: o.number, instalments: o.instalments, accountId: o.accountId
    })),
    ...statements.filter(s => s.remainingPaise > 0).map(s => ({
      kind: 'statement', id: idOf(s), name: nameOf.get(String(s.accountId)), detail: 'statement', dueDate: s.dueDate, amountPaise: s.balancePaise,
      paidPaise: s.repaidPaise, remainingPaise: s.remainingPaise, minimumRemainingPaise: s.minimumRemainingPaise, viaCard: false, overdue: s.dueDate < today, accountId: s.accountId
    }))
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name))
}
// spentToday holds today's expenses and refunds that do not pay a planned bill.
export function describePosition({ today, paydayDay, accounts, obligations, spentToday }) {
  const payday = paydayDay ? nextPayday(today, paydayDay) : null
  const summary = availability({ ...liquidTotals(accounts), obligations, payday })
  const cash = new Set(accounts.filter(isLiquid).map(idOf))
  return {
    today, ...summary, payday,
    // The whole balance of each, with money kept for bills and goals still in it.
    accounts: accounts.filter(a => isLiquid(a) && !a.archived).map(a => ({ id: idOf(a), name: a.name, type: a.type, balancePaise: a.balancePaise })),
    daily: payday ? dailyAllowance({ availablePaise: summary.availablePaise, daysLeft: daysBetween(today, payday), transactions: spentToday, isCash: id => cash.has(id) }) : null,
    // Shown beside the figure so nothing left out of it is hidden.
    unbilledPaise: sum(accounts.filter(a => a.type === 'credit').map(a => Math.max(0, a.outstandingPaise - (a.statement?.remainingPaise ?? 0)))),
    viaCardPaise: payday ? sum(obligations.filter(o => o.viaCard && o.dueDate < payday).map(o => o.remainingPaise)) : 0,
    obligations: obligations.map(o => ({ ...o, counted: Boolean(payday) && !o.viaCard && o.dueDate < payday }))
  }
}

export function describeBudgets({ month, budgets, spending, canCopy }) {
  const spentOf = new Map(spending.map(s => [String(s.categoryId), s.netPaise]))
  const items = budgets.map(b => {
    const spentPaise = spentOf.get(String(b.categoryId)) ?? 0
    const status = spentPaise > b.limitPaise ? 'over' : spentPaise === b.limitPaise ? 'reached' : spentPaise * 5 >= b.limitPaise * 4 ? 'near' : 'ok'
    return { ...b, spentPaise, remainingPaise: Math.max(0, b.limitPaise - spentPaise), overPaise: Math.max(0, spentPaise - b.limitPaise), status }
  }).sort((a, b) => b.spentPaise / b.limitPaise - a.spentPaise / a.limitPaise)
  const budgeted = new Set(budgets.map(b => String(b.categoryId)))
  return { month, items, unbudgeted: spending.filter(s => s.netPaise > 0 && !budgeted.has(String(s.categoryId))), canCopy }
}

export const entryValue = e => e.kind === 'contribution' ? e.amountPaise : -e.amountPaise
export const heldIn = (entries, accountId) => sum(entries.filter(e => String(e.accountId) === String(accountId)).map(entryValue))
export function describeGoal(goal, today) {
  const savedPaise = sum(goal.entries.map(entryValue))
  const accounts = [...new Set(goal.entries.map(e => String(e.accountId)))]
  return {
    ...goal, savedPaise, plan: goalPlan({ ...goal, savedPaise, today }),
    entries: [...goal.entries].sort((a, b) => b.date.localeCompare(a.date) || idOf(b).localeCompare(idOf(a))),
    holdings: accounts.map(accountId => ({ accountId, amountPaise: heldIn(goal.entries, accountId) })).filter(h => h.amountPaise > 0)
  }
}

// Entry defaults come from history. `expenses` is newest first. shops holds how each shop was last recorded.
export function describeDefaults(expenses) {
  const recent = expenses.slice(0, 60)
  const shops = new Map()
  for (const e of expenses) {
    const key = shopKey(e.merchant)
    if (key && !shops.has(key)) shops.set(key, { key, categoryId: String(e.categoryId), accountId: String(e.accountId), method: e.method, upiId: e.upiId ?? null })
  }
  const unique = values => [...new Set(values.filter(Boolean).map(String))]
  return {
    accountId: recent[0] ? String(recent[0].accountId) : null, method: recent[0]?.method ?? 'upi', upiId: recent[0]?.upiId ?? null,
    categoryIds: unique(recent.map(r => r.categoryId)).slice(0, 6), merchants: unique(recent.map(r => r.merchant)).slice(0, 20), shops: [...shops.values()].slice(0, 200)
  }
}
export const shopKey = name => name.trim().replace(/\s+/g, ' ').toLowerCase()
