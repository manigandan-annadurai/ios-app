import mongoose from 'mongoose'
import { clock } from '../config.js'
import { localDate, toInstant } from '../domain/dates.js'
import { effectsFor, isLiquid } from '../domain/ledger.js'
import { formatInr } from '../domain/money.js'
import { describeOwed, paybackProblem, sharedTotal, sharesProblem } from '../domain/sharing.js'
import { paidWithUpi } from '../domain/upi.js'
import { describeDefaults } from '../domain/views.js'
import { conflict, invalid, notFound } from '../http/errors.js'
import { Account, Category, Occurrence, Transaction } from '../models/index.js'
import { OWN } from './analytics.js'
import { createOnce } from './idempotency.js'
import { withUserLock } from './lock.js'

export const todayFor = user => localDate(clock.now(), user.timezone)
const total = async match => (await Transaction.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: '$amountPaise' } } }]))[0]?.total ?? 0

// What was paid back, by share. Narrow it to one expense by passing match.
async function paidBack(userId, match = {}) {
  const rows = await Transaction.aggregate([{ $match: { userId, type: 'payback', ...match } }, { $group: { _id: '$shareId', total: { $sum: '$amountPaise' } } }])
  return new Map(rows.map(r => [String(r._id), r.total]))
}
const stopOn = problem => { if (problem) throw invalid(problem.message, problem.field) }

// Checks every reference against the owner and the rules of the transaction type.
async function resolve(user, input, existing) {
  const userId = user._id
  const { type } = input
  const [account, toAccount, category] = await Promise.all([
    Account.findOne({ _id: input.accountId, userId }).lean(),
    input.toAccountId ? Account.findOne({ _id: input.toAccountId, userId }).lean() : null,
    input.categoryId ? Category.findOne({ _id: input.categoryId, userId }).lean() : null
  ])
  if (!account) throw invalid('Choose one of your accounts.', 'accountId')
  if (input.toAccountId && !toAccount) throw invalid('Choose one of your accounts.', 'toAccountId')
  if (input.categoryId && !category) throw invalid('Choose one of your categories.', 'categoryId')
  const kept = (row, id) => existing && String(existing[id]) === String(row._id)
  if (account.archived && !kept(account, 'accountId')) throw invalid('This account is archived.', 'accountId')
  if (toAccount?.archived && !kept(toAccount, 'toAccountId')) throw invalid('This account is archived.', 'toAccountId')
  if (category?.archived && !kept(category, 'categoryId')) throw invalid('This category is archived.', 'categoryId')

  if (type === 'transfer' && !(isLiquid(account) && isLiquid(toAccount))) throw invalid('Transfers move money between cash and savings. Use a repayment for a card.', 'toAccountId')
  if (type === 'repayment' && !isLiquid(account)) throw invalid('Repay from cash or savings.', 'accountId')
  if (type === 'repayment' && toAccount.type !== 'credit') throw invalid('Choose a credit card to repay.', 'toAccountId')
  if (type === 'income' && !isLiquid(account)) throw invalid('Income goes to cash or savings. Record card credits as refunds.', 'accountId')
  if (type === 'payback' && !isLiquid(account)) throw invalid('Choose the cash or savings account it came into.', 'accountId')
  if (category && category.kind !== (type === 'income' ? 'income' : 'expense')) throw invalid('This category does not fit the transaction type.', 'categoryId')

  const today = todayFor(user)
  if (input.date > today) throw invalid('Transactions cannot be dated in the future. Use a commitment for upcoming bills.', 'date')
  let occurredAt
  if (existing && !input.time && existing.localDate === input.date) occurredAt = existing.occurredAt
  else if (input.time) occurredAt = toInstant(input.date, input.time, user.timezone)
  else occurredAt = input.date === today ? clock.now() : toInstant(input.date, '12:00', user.timezone)
  if (occurredAt > clock.now()) throw invalid('This time has not happened yet.', 'time')

  if (input.refundOfId) {
    const original = await Transaction.findOne({ _id: input.refundOfId, userId, type: 'expense' }).lean()
    if (!original) throw invalid('Choose one of your expenses.', 'refundOfId')
    if (String(original.categoryId) !== input.categoryId) throw invalid('A linked refund uses the category of the original expense.', 'categoryId')
    if (input.date < original.localDate) throw invalid('A refund cannot be earlier than the expense.', 'date')
    const refunded = await total({ userId, refundOfId: original._id, ...(existing && { _id: { $ne: existing._id } }) })
    const left = original.amountPaise - (original.sharedPaise ?? 0) - refunded
    if (input.amountPaise > left) throw invalid(`Only ${formatInr(left)} of this expense is left to refund.`, 'amountPaise')
  }
  const { date, time, version, shares = [], ...fields } = input
  if (type === 'payback') {
    const expense = await Transaction.findOne({ _id: input.shareOfId, userId, type: 'expense' }).lean()
    const share = expense?.shares?.find(s => String(s._id) === input.shareId)
    const paid = share && await paidBack(userId, { shareId: share._id, ...(existing && { _id: { $ne: existing._id } }) })
    stopOn(paybackProblem({ expense, share, amountPaise: input.amountPaise, date, paidPaise: paid?.get(input.shareId) ?? 0 }))
    fields.merchant = share.name
  }
  const previous = existing?.shares ?? []
  if (shares.length || previous.length) {
    stopOn(sharesProblem({ shares, previous, amountPaise: input.amountPaise, refundedPaise: existing?.refundedPaise, paidOf: previous.length ? await paidBack(userId, { shareOfId: existing._id }) : undefined }))
  }
  return {
    ...fields, upiId: paidWithUpi(input, existing), occurredAt, localDate: date, effects: effectsFor(input), sharedPaise: sharedTotal(shares),
    shares: shares.map(({ id, ...s }) => ({ _id: id ? oid(id) : new mongoose.Types.ObjectId(), ...s }))
  }
}

// Used by plain entry and by bill payments. The caller holds the user lock.
export const insertTransaction = async (user, input, key, extraInput = {}) =>
  createOnce(Transaction, user._id, key, { ...input, ...extraInput }, async extra =>
    (await Transaction.create({ ...await resolve(user, input), ...extraInput, ...extra, userId: user._id })).toObject())
export const createTransaction = (user, input, key) => withUserLock(user._id, () => insertTransaction(user, input, key))

export async function getTransaction(userId, id) {
  const row = await Transaction.findOne({ _id: id, userId }).lean()
  if (!row) throw notFound('Transaction')
  const refundedPaise = row.type === 'expense' ? await total({ userId, refundOfId: row._id }) : 0
  return { ...row, refundedPaise }
}

export const updateTransaction = (user, id, input) => withUserLock(user._id, async () => {
  const userId = user._id
  const existing = await getTransaction(userId, id)
  const stale = () => conflict('This transaction changed somewhere else. Reload it and try again.', 'stale')
  if (existing.version !== input.version) throw stale()
  if (existing.refundedPaise > 0) {
    if (input.type !== 'expense') throw invalid('This expense has refunds linked to it, so its type cannot change.', 'type')
    if (input.amountPaise < existing.refundedPaise) throw invalid(`${formatInr(existing.refundedPaise)} was already refunded. Enter at least that much.`, 'amountPaise')
    if (input.categoryId !== String(existing.categoryId)) throw invalid('This expense has linked refunds, so its category cannot change.', 'categoryId')
    if (await Transaction.exists({ userId, refundOfId: id, localDate: { $lt: input.date } })) throw invalid('This expense cannot be later than its refund.', 'date')
  }
  if (existing.sharedPaise > 0 && await Transaction.exists({ userId, shareOfId: id, localDate: { $lt: input.date } })) throw invalid('This expense cannot be later than the money paid back for it.', 'date')
  if (existing.occurrenceId) {
    if (input.type !== existing.type) throw invalid('This payment is linked to a bill, so its type cannot change. Unlink it first.', 'type')
    const occurrence = await Occurrence.findOne({ _id: existing.occurrenceId, userId }).lean()
    const others = await total({ userId, occurrenceId: existing.occurrenceId, _id: { $ne: existing._id } })
    if (occurrence && input.amountPaise > occurrence.amountPaise - others) throw invalid(`The linked bill has ${formatInr(occurrence.amountPaise - others)} due. Adjust the bill or unlink it first.`, 'amountPaise')
  }
  const fields = await resolve(user, input, existing)
  const row = await Transaction.findOneAndUpdate({ _id: id, userId, version: input.version }, { $set: fields, $inc: { version: 1 } }, { returnDocument: 'after' }).lean()
  if (!row) throw stale()
  return row
})

export const deleteTransaction = (userId, id) => withUserLock(userId, async () => {
  const row = await getTransaction(userId, id)
  if (row.refundedPaise > 0) throw conflict('This expense has a linked refund. Delete the refund first.', 'has_refunds')
  if (await Transaction.exists({ userId, shareOfId: id })) throw conflict('Someone has paid you back for this expense. Delete that payment first.', 'has_paybacks')
  await Transaction.deleteOne({ _id: id, userId })
})

const oid = id => mongoose.Types.ObjectId.createFromHexString(id)
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
async function matchFor(userId, f) {
  const match = { userId }
  if (f.types?.length) match.type = { $in: f.types }
  if (f.accountId) match['effects.accountId'] = oid(f.accountId)
  if (f.categoryId) match.categoryId = oid(f.categoryId)
  if (f.method) match.method = f.method
  if (f.from || f.to) match.localDate = { ...(f.from && { $gte: f.from }), ...(f.to && { $lte: f.to }) }
  if (f.q) {
    const like = new RegExp(escape(f.q), 'i')
    const categories = await Category.find({ userId, name: like }).distinct('_id')
    match.$or = [{ merchant: like }, { note: like }, { categoryId: { $in: categories } }]
  }
  return match
}
const ORDER = { localDate: -1, occurredAt: -1, _id: -1 }
export async function listTransactions(userId, { page, limit, ...filters }) {
  const match = await matchFor(userId, filters)
  const [items, groups] = await Promise.all([
    Transaction.find(match).sort(ORDER).skip((page - 1) * limit).limit(limit).lean(),
    Transaction.aggregate([{ $match: match }, { $group: { _id: '$type', count: { $sum: 1 }, total: { $sum: OWN } } }])
  ])
  const of = type => groups.find(g => g._id === type)?.total ?? 0
  const count = groups.reduce((n, g) => n + g.count, 0)
  return { items, page, limit, count, pages: Math.max(1, Math.ceil(count / limit)), netSpendingPaise: of('expense') - of('refund'), incomePaise: of('income') }
}
export const exportCursor = async (userId, filters) => Transaction.find(await matchFor(userId, filters)).sort(ORDER).lean().cursor()

export async function entryDefaults(userId) {
  const recent = await Transaction.find({ userId, type: 'expense' }).sort({ createdAt: -1 }).limit(500).select('accountId categoryId method merchant upiId').lean()
  return describeDefaults(recent)
}
export async function loadOwed(userId) {
  const expenses = await Transaction.find({ userId, sharedPaise: { $gt: 0 } }).sort({ localDate: 1, _id: 1 }).select('shares merchant categoryId localDate').lean()
  return describeOwed({ expenses, paidOf: expenses.length ? await paidBack(userId) : new Map() })
}
