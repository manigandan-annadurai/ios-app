import { addDays, monthOf } from '../domain/dates.js'
import { formatInr, sum } from '../domain/money.js'
import { schedule } from '../domain/recurrence.js'
import { describeObligations, describeSchedule, isIncoming } from '../domain/views.js'
import { conflict, invalid, notFound } from '../http/errors.js'
import { Account, Category, Commitment, Occurrence, Transaction } from '../models/index.js'
import { currentStatements } from './balances.js'
import { createOnce } from './idempotency.js'
import { withUserLock } from './lock.js'
import { insertTransaction, todayFor } from './transactions.js'

const HORIZON = 62

// Idempotent: existing periods are left alone and a racing insert loses to the unique index.
export async function ensureOccurrences(userId, today) {
  const through = addDays(today, HORIZON)
  const commitments = await Commitment.find({ userId, stoppedOn: null }).lean()
  const operations = commitments.flatMap(c => schedule(c, through).map(({ period, dueDate, number }) => ({
    updateOne: {
      filter: { commitmentId: c._id, period },
      update: { $setOnInsert: { userId, dueDate, number, amountPaise: c.amountPaise, adjusted: false, skipped: false } }, upsert: true
    }
  })))
  if (!operations.length) return
  try { await Occurrence.bulkWrite(operations, { ordered: false }) } catch (err) { if (err.code !== 11000) throw err }
}

async function paidByOccurrence(userId) {
  const rows = await Transaction.aggregate([
    { $match: { userId, occurrenceId: { $ne: null } } },
    { $group: { _id: '$occurrenceId', paid: { $sum: '$amountPaise' }, payments: { $push: { id: '$_id', amountPaise: '$amountPaise', localDate: '$localDate', accountId: '$accountId' } } } }
  ])
  return new Map(rows.map(r => [String(r._id), r]))
}
export async function loadSchedule(user) {
  const userId = user._id
  const today = todayFor(user)
  await ensureOccurrences(userId, today)
  const [commitments, occurrences, paid, accounts] = await Promise.all([
    Commitment.find({ userId }).sort({ stoppedOn: 1, dayOfMonth: 1, _id: 1 }).lean(), Occurrence.find({ userId }).sort({ dueDate: 1, _id: 1 }).lean(),
    paidByOccurrence(userId), Account.find({ userId }).select('type').lean()
  ])
  return describeSchedule({ today, commitments, occurrences, paid, cardIds: accounts.filter(a => a.type === 'credit').map(a => a._id) })
}

export async function loadObligations(user, plan) {
  const { occurrences, today } = plan ?? await loadSchedule(user)
  const [statements, cards] = await Promise.all([currentStatements(user._id), Account.find({ userId: user._id, type: 'credit' }).lean()])
  return describeObligations({ today, occurrences, statements, cards })
}

async function checkReferences(userId, input) {
  const [account, category] = await Promise.all([Account.findOne({ _id: input.accountId, userId }).lean(), Category.findOne({ _id: input.categoryId, userId }).lean()])
  if (!account || account.archived) throw invalid('Choose one of your active accounts.', 'accountId')
  if (!category || category.archived) throw invalid('Choose one of your active categories.', 'categoryId')
  if (category.kind !== (isIncoming(input) ? 'income' : 'expense')) throw invalid('This category does not fit the commitment.', 'categoryId')
  if (isIncoming(input) && account.type === 'credit') throw invalid('Salary goes to cash or savings.', 'accountId')
}
export const createCommitment = (user, input, key) => withUserLock(user._id, () =>
  createOnce(Commitment, user._id, key, input, async extra => {
    await checkReferences(user._id, input)
    const row = (await Commitment.create({ ...input, ...extra, userId: user._id })).toObject()
    await ensureOccurrences(user._id, todayFor(user))
    return row
  }))

export const updateCommitment = (user, id, input) => withUserLock(user._id, async () => {
  const userId = user._id
  const today = todayFor(user)
  const existing = await Commitment.findOne({ _id: id, userId }).lean()
  if (!existing) throw notFound('Commitment')
  if (existing.stoppedOn) throw conflict('This commitment has stopped. Add a new one instead.')
  await checkReferences(userId, input)
  const ids = await Occurrence.find({ userId, commitmentId: id }).distinct('_id')
  const paidIds = await Transaction.find({ userId, occurrenceId: { $in: ids } }).distinct('occurrenceId')
  if (paidIds.length) {
    if (['firstMonth', 'intervalMonths'].some(f => existing[f] !== input[f]) || isIncoming(existing) !== isIncoming(input)) {
      throw conflict('Payments are linked to this schedule, so its start and frequency are fixed. Stop it and add a new one.')
    }
    const used = await Occurrence.find({ _id: { $in: paidIds } }).sort({ number: -1 }).limit(1).lean()
    if (input.instalments && used[0].number > input.instalments) throw invalid(`Instalment ${used[0].number} already has a payment.`, 'instalments')
  }
  await Commitment.updateOne({ _id: id, userId }, input)
  // With payments on record, past arrears keep the terms they had. Only what is still ahead is rebuilt.
  await Occurrence.deleteMany({
    userId, commitmentId: id, _id: { $nin: paidIds },
    ...(paidIds.length && { dueDate: { $gte: today }, adjusted: false, skipped: false })
  })
  await ensureOccurrences(userId, today)
  return Commitment.findOne({ _id: id, userId }).lean()
})

export const stopCommitment = (user, id) => withUserLock(user._id, async () => {
  const today = todayFor(user)
  const row = await Commitment.findOneAndUpdate({ _id: id, userId: user._id, stoppedOn: null }, { stoppedOn: today }, { returnDocument: 'after' }).lean()
  if (!row) throw notFound('Active commitment')
  const paidIds = await Transaction.find({ userId: user._id, occurrenceId: { $ne: null } }).distinct('occurrenceId')
  await Occurrence.deleteMany({ userId: user._id, commitmentId: id, dueDate: { $gte: today }, _id: { $nin: paidIds } })
  return row
})
export const deleteCommitment = (userId, id) => withUserLock(userId, async () => {
  if (!await Commitment.exists({ _id: id, userId })) throw notFound('Commitment')
  const ids = await Occurrence.find({ userId, commitmentId: id }).distinct('_id')
  if (await Transaction.exists({ userId, occurrenceId: { $in: ids } })) throw conflict('Payments are linked to this commitment. Stop it instead to keep the history.', 'in_use')
  await Commitment.deleteOne({ _id: id, userId })
  await Occurrence.deleteMany({ userId, commitmentId: id })
})

const paidOn = async (userId, occurrenceId) => sum((await Transaction.find({ userId, occurrenceId }).select('amountPaise').lean()).map(t => t.amountPaise))
async function findOccurrence(userId, id) {
  const occurrence = await Occurrence.findOne({ _id: id, userId }).lean()
  const commitment = occurrence && await Commitment.findOne({ _id: occurrence.commitmentId, userId }).lean()
  if (!commitment) throw notFound('Bill')
  return { occurrence, commitment }
}
export const updateOccurrence = (userId, id, input) => withUserLock(userId, async () => {
  await findOccurrence(userId, id)
  const paid = await paidOn(userId, id)
  if (input.skipped && paid > 0) throw conflict('This bill has a payment. Unlink the payment before skipping it.')
  if (input.amountPaise && input.amountPaise < paid) throw invalid(`${formatInr(paid)} is already paid. Enter at least that much.`, 'amountPaise')
  return Occurrence.findOneAndUpdate({ _id: id, userId }, { ...input, ...(input.amountPaise && { adjusted: true }) }, { returnDocument: 'after' }).lean()
})

export const payOccurrence = (user, id, input, key) => withUserLock(user._id, async () => {
  const userId = user._id
  const { occurrence, commitment } = await findOccurrence(userId, id)
  const type = isIncoming(commitment) ? 'income' : 'expense'
  // A retry of a payment that already went through must succeed even though nothing is left to pay.
  const replay = key && await Transaction.exists({ userId, idempotencyKey: key })
  const remaining = occurrence.amountPaise - await paidOn(userId, id)
  const check = amount => {
    if (replay) return
    if (occurrence.skipped) throw conflict('This bill is skipped. Restore it first.')
    if (remaining <= 0) throw conflict('This bill is already paid.', 'already_paid')
    if (amount > remaining) throw invalid(`Only ${formatInr(remaining)} remains. Adjust the bill amount first if it was higher.`, 'amountPaise')
  }
  if (!input.transactionId) {
    check(input.amountPaise)
    return insertTransaction(user, {
      type, ...input, toAccountId: null, refundOfId: null, categoryId: String(commitment.categoryId), merchant: commitment.name
    }, key, { occurrenceId: occurrence._id })
  }
  const existing = await Transaction.findOne({ _id: input.transactionId, userId }).lean()
  if (!existing) throw notFound('Transaction')
  if (String(existing.occurrenceId) === id) return existing
  if (existing.occurrenceId) throw conflict('This transaction already pays another bill.')
  if (existing.type !== type) throw invalid(`Choose an ${type} transaction.`, 'transactionId')
  check(existing.amountPaise)
  return Transaction.findOneAndUpdate({ _id: existing._id, userId, occurrenceId: null }, { $set: { occurrenceId: occurrence._id }, $inc: { version: 1 } }, { returnDocument: 'after' }).lean()
})
export const unlinkPayment = (userId, id, transactionId) => withUserLock(userId, async () => {
  const row = await Transaction.findOneAndUpdate({ _id: transactionId, userId, occurrenceId: id }, { $set: { occurrenceId: null }, $inc: { version: 1 } }).lean()
  if (!row) throw notFound('Payment')
})
export const paymentCandidates = async (userId, id) => {
  const { occurrence, commitment } = await findOccurrence(userId, id)
  const remaining = occurrence.amountPaise - await paidOn(userId, id)
  return Transaction.find({
    userId, type: isIncoming(commitment) ? 'income' : 'expense', occurrenceId: null, amountPaise: { $lte: remaining },
    localDate: { $gte: addDays(occurrence.dueDate, -45) }
  }).sort({ localDate: -1, occurredAt: -1 }).limit(30).lean()
}
export const currentMonth = user => monthOf(todayFor(user))
