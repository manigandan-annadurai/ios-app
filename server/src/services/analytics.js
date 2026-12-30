import { addMonths, monthEnd, monthStart } from '../domain/dates.js'
import { comparisonPeriod, compareCategories, cumulative } from '../domain/period.js'
import { describeCalendar, describeDays, describeWeek, weekPeriods } from '../domain/week.js'
import { Account, Category, Transaction } from '../models/index.js'

// What people owe you for a shared expense is left out. Only expenses have a shared part.
export const OWN = { $subtract: ['$amountPaise', { $ifNull: ['$sharedPaise', 0] }] }
const NET = { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, OWN, { $multiply: ['$amountPaise', -1] }] } }
const spending = (userId, from, to) => ({ $match: { userId, type: { $in: ['expense', 'refund'] }, localDate: { $gte: from, $lte: to } } })

export async function spendingByCategory(userId, from, to) {
  const rows = await Transaction.aggregate([spending(userId, from, to), { $group: { _id: '$categoryId', netPaise: NET, count: { $sum: 1 } } }])
  return rows.map(r => ({ categoryId: r._id, netPaise: r.netPaise, count: r.count })).sort((a, b) => b.netPaise - a.netPaise)
}
async function spendingByDay(userId, from, to) {
  const rows = await Transaction.aggregate([spending(userId, from, to), { $group: { _id: '$localDate', netPaise: NET } }])
  return new Map(rows.map(r => [r._id, r.netPaise]))
}

export async function calendarMonth(userId, month) {
  const [from, to] = [monthStart(month), monthEnd(month)]
  const [spent, came] = await Promise.all([spendingByDay(userId, from, to), Transaction.aggregate([
    { $match: { userId, type: { $in: ['income', 'payback'] }, localDate: { $gte: from, $lte: to } } }, { $group: { _id: '$localDate', total: { $sum: '$amountPaise' } } }
  ])])
  return describeCalendar({ month, spent, came: new Map(came.map(r => [r._id, r.total])) })
}
export async function compareSpending(userId, month, today) {
  const period = comparisonPeriod(month, today)
  const [now, before, categories] = await Promise.all([
    spendingByCategory(userId, period.from, period.to), spendingByCategory(userId, period.previousFrom, period.previousTo), Category.find({ userId }).lean()
  ])
  return compareCategories({ now, before, categories, period })
}

export async function weeklySummary(userId, today) {
  const categories = await Category.find({ userId }).lean()
  const of = async (period, live) => describeWeek({ period, live, categories, now: await spendingByCategory(userId, period.from, period.to), before: await spendingByCategory(userId, period.previousFrom, period.previousTo) })
  const { current, last } = weekPeriods(today)
  const [now, before] = await Promise.all([spendingByDay(userId, current.from, current.to), spendingByDay(userId, last.from, last.to)])
  return { current: await of(current, true), last: await of(last, false), days: describeDays({ today, now, before }) }
}

export async function cumulativeSeries(userId, period) {
  const [now, before] = await Promise.all([spendingByDay(userId, period.from, period.to), spendingByDay(userId, period.previousFrom, period.previousTo)])
  return cumulative({ now, before, period })
}

export async function monthlyTotals(userId, lastMonth, count) {
  const firstMonth = addMonths(lastMonth, 1 - count)
  const range = { userId, localDate: { $gte: monthStart(firstMonth), $lte: monthEnd(lastMonth) } }
  const monthKey = { $substrBytes: ['$localDate', 0, 7] }
  const liquid = await Account.find({ userId, type: { $in: ['cash', 'savings'] } }).distinct('_id')
  const [types, cash] = await Promise.all([
    Transaction.aggregate([{ $match: range }, { $group: { _id: { month: monthKey, type: '$type' }, total: { $sum: OWN } } }]),
    Transaction.aggregate([{ $match: range }, { $unwind: '$effects' }, { $match: { 'effects.accountId': { $in: liquid } } },
      { $group: { _id: monthKey, total: { $sum: '$effects.deltaPaise' } } }])
  ])
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(firstMonth, i)
    const of = type => types.find(r => r._id.month === month && r._id.type === type)?.total ?? 0
    return { month, incomePaise: of('income'), netSpendingPaise: of('expense') - of('refund'), cashFlowPaise: cash.find(r => r._id === month)?.total ?? 0 }
  })
}
