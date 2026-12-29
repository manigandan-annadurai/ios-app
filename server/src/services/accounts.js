import { conflict, invalid, notFound } from '../http/errors.js'
import { Account, Commitment, Goal, Statement, Transaction } from '../models/index.js'
import { accountsWithBalances } from './balances.js'
import { createOnce } from './idempotency.js'
import { withUserLock } from './lock.js'

export async function getAccount(userId, id) {
  const account = (await accountsWithBalances(userId)).find(a => String(a._id) === id)
  if (!account) throw notFound('Account')
  if (account.type !== 'credit') return account
  const [statements, payments] = await Promise.all([
    Statement.find({ userId, accountId: id }).sort({ statementDate: -1 }).limit(24).lean(),
    Transaction.find({ userId, type: 'repayment', toAccountId: id }).sort({ localDate: -1, occurredAt: -1 }).limit(50).lean()
  ])
  return { ...account, statements, payments }
}
export const createAccount = (userId, input, key) => withUserLock(userId, () =>
  createOnce(Account, userId, key, input, async extra => (await Account.create({ ...input, ...extra, userId })).toObject()))

export const updateAccount = (userId, id, input) => withUserLock(userId, async () => {
  const account = (await accountsWithBalances(userId)).find(a => String(a._id) === id)
  if (!account) throw notFound('Account')
  if ((account.type === 'credit') !== (input.type === 'credit')) throw invalid('A credit card and a cash account cannot be swapped. Add a new account instead.', 'type')
  if (input.archived && !account.archived) {
    if (account.balancePaise !== 0) throw conflict('Bring the balance to ₹0 before archiving this account.')
    if (account.reservedPaise) throw conflict('Withdraw the goal money held here before archiving this account.')
    if (await Commitment.exists({ userId, accountId: id, stoppedOn: null })) throw conflict('An active commitment uses this account. Change or stop it first.')
  }
  return Account.findOneAndUpdate({ _id: id, userId }, input, { returnDocument: 'after' }).lean()
})

export const deleteAccount = (userId, id) => withUserLock(userId, async () => {
  if (!await Account.exists({ _id: id, userId })) throw notFound('Account')
  const used = await Promise.all([
    Transaction.exists({ userId, 'effects.accountId': id }), Commitment.exists({ userId, accountId: id }), Goal.exists({ userId, 'entries.accountId': id })
  ])
  if (used.some(Boolean)) throw conflict('This account has history. Archive it instead to keep your records correct.', 'in_use')
  await Statement.deleteMany({ userId, accountId: id })
  await Account.deleteOne({ _id: id, userId })
})

export const saveStatement = (userId, accountId, input, today, statementId) => withUserLock(userId, async () => {
  const account = await Account.findOne({ _id: accountId, userId }).lean()
  if (!account) throw notFound('Account')
  if (account.type !== 'credit') throw invalid('Only credit cards have statements.')
  if (input.statementDate > today) throw invalid('The statement date cannot be in the future.', 'statementDate')
  try {
    if (!statementId) return (await Statement.create({ ...input, userId, accountId })).toObject()
    const row = await Statement.findOneAndUpdate({ _id: statementId, userId, accountId }, input, { returnDocument: 'after' }).lean()
    if (!row) throw notFound('Statement')
    return row
  } catch (err) {
    if (err.code === 11000) throw invalid('A statement with this date already exists.', 'statementDate')
    throw err
  }
})
export const deleteStatement = async (userId, accountId, _id) => {
  const { deletedCount } = await Statement.deleteOne({ _id, userId, accountId })
  if (!deletedCount) throw notFound('Statement')
}
