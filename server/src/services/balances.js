import { assertSafe } from '../domain/money.js'
import { describeAccounts, describeStatement, entryValue } from '../domain/views.js'
import { Account, Goal, Statement, Transaction } from '../models/index.js'

export async function effectTotals(userId, extra = {}) {
  const rows = await Transaction.aggregate([
    { $match: { userId, ...extra } }, { $unwind: '$effects' },
    { $group: { _id: '$effects.accountId', total: { $sum: '$effects.deltaPaise' } } }
  ])
  return new Map(rows.map(r => [String(r._id), assertSafe(r.total)]))
}

// What each account holds for goals. This is a claim on money already there, never a second asset.
export async function reservations(userId) {
  const byAccount = new Map()
  for (const goal of await Goal.find({ userId }).lean()) {
    for (const e of goal.entries) {
      const id = String(e.accountId)
      byAccount.set(id, (byAccount.get(id) ?? 0) + entryValue(e))
    }
  }
  return byAccount
}

// Latest statement per card with repayments dated on or after the statement date taken off.
export async function currentStatements(userId) {
  const latest = await Statement.aggregate([
    { $match: { userId } }, { $sort: { statementDate: -1 } }, { $group: { _id: '$accountId', doc: { $first: '$$ROOT' } } }
  ])
  return Promise.all(latest.map(async ({ doc }) => {
    const [row] = await Transaction.aggregate([
      { $match: { userId, type: 'repayment', toAccountId: doc.accountId, localDate: { $gte: doc.statementDate } } },
      { $group: { _id: null, total: { $sum: '$amountPaise' } } }
    ])
    return describeStatement(doc, row?.total ?? 0)
  }))
}

export async function accountsWithBalances(userId) {
  const [accounts, effects, reserved, statements] = await Promise.all([
    Account.find({ userId }).sort({ archived: 1, createdAt: 1, _id: 1 }).lean(), effectTotals(userId), reservations(userId), currentStatements(userId)
  ])
  return describeAccounts({ accounts, effects, reserved, statements })
}
