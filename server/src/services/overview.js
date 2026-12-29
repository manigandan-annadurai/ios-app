import { monthEnd, monthOf, monthStart } from '../domain/dates.js'
import { describePosition } from '../domain/views.js'
import { invalid } from '../http/errors.js'
import { Transaction } from '../models/index.js'
import { compareSpending, cumulativeSeries, monthlyTotals, weeklySummary } from './analytics.js'
import { accountsWithBalances } from './balances.js'
import { listBudgets } from './budgets.js'
import { loadObligations } from './commitments.js'
import { loadOwed, todayFor } from './transactions.js'

export function pastOrCurrentMonth(user, month) {
  const current = monthOf(todayFor(user))
  if (month && month > current) throw invalid('Choose this month or an earlier one.', 'month')
  return month ?? current
}

export async function loadPosition(user) {
  const today = todayFor(user)
  const [accounts, obligations] = await Promise.all([accountsWithBalances(user._id), loadObligations(user)])
  return describePosition({ today, paydayDay: user.paydayDay, accounts, obligations })
}

export async function loadOverview(user, requested) {
  const month = pastOrCurrentMonth(user, requested)
  const userId = user._id
  const [position, comparison, [totals], recent, budgets, hasTransactions, week, owed] = await Promise.all([
    loadPosition(user), compareSpending(userId, month, todayFor(user)), monthlyTotals(userId, month, 1),
    Transaction.find({ userId, localDate: { $gte: monthStart(month), $lte: monthEnd(month) } }).sort({ localDate: -1, occurredAt: -1, _id: -1 }).limit(8).lean(),
    listBudgets(userId, month), Transaction.exists({ userId }), weeklySummary(userId, todayFor(user)), loadOwed(userId)
  ])
  return {
    month, position, ...comparison, monthTotals: totals, series: await cumulativeSeries(userId, comparison.period), recent,
    budgetAlerts: budgets.items.filter(b => b.status !== 'ok'), hasTransactions: Boolean(hasTransactions), week, owedPaise: owed.totalPaise
  }
}
export async function loadReport(user, { month: requested, months }) {
  const month = pastOrCurrentMonth(user, requested)
  const [comparison, trend] = await Promise.all([compareSpending(user._id, month, todayFor(user)), monthlyTotals(user._id, month, months)])
  return { month, ...comparison, trend }
}
