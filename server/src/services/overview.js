import { addMonths, monthEnd, monthOf, monthStart } from '../domain/dates.js'
import { describeMonth } from '../domain/summary.js'
import { describePosition } from '../domain/views.js'
import { invalid } from '../http/errors.js'
import { Transaction } from '../models/index.js'
import { calendarMonth, compareSpending, cumulativeSeries, monthlyTotals, OWN, weeklySummary } from './analytics.js'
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
  const [accounts, obligations, spentToday] = await Promise.all([
    accountsWithBalances(user._id), loadObligations(user),
    Transaction.find({ userId: user._id, localDate: today, type: { $in: ['expense', 'refund'] }, occurrenceId: null }).select('type amountPaise sharedPaise accountId refundOfId').lean()
  ])
  return describePosition({ today, paydayDay: user.paydayDay, accounts, obligations, spentToday })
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
export const loadCalendar = async (user, requested) => calendarMonth(user._id, pastOrCurrentMonth(user, requested))
export async function loadReport(user, { month: requested, months }) {
  const month = pastOrCurrentMonth(user, requested)
  const [comparison, trend] = await Promise.all([compareSpending(user._id, month, todayFor(user)), monthlyTotals(user._id, month, months)])
  return { month, ...comparison, trend }
}
// Only months that have ended, so the comparison is always between two whole months.
export async function loadSummary(user, requested) {
  const today = todayFor(user)
  const month = requested ?? addMonths(monthOf(today), -1)
  if (month >= monthOf(today)) throw invalid('Choose a month that has ended.', 'month')
  const userId = user._id
  const range = { userId, localDate: { $gte: monthStart(month), $lte: monthEnd(month) } }
  const [comparison, trend, count, [biggest], budgets] = await Promise.all([
    compareSpending(userId, month, today), monthlyTotals(userId, month, 2), Transaction.countDocuments(range),
    Transaction.aggregate([{ $match: { ...range, type: 'expense' } }, { $set: { own: OWN } }, { $sort: { own: -1, _id: 1 } }, { $limit: 1 }]), listBudgets(userId, month)
  ])
  return describeMonth({ month, trend, comparison, count, budgets: budgets.items, biggest: biggest ? { merchant: biggest.merchant, categoryId: biggest.categoryId, amountPaise: biggest.own, localDate: biggest.localDate } : null })
}
