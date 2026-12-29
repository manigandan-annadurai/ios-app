import { isLiquid } from '../domain/ledger.js'
import { formatInr } from '../domain/money.js'
import { describeGoal as describe, heldIn } from '../domain/views.js'
import { invalid, notFound } from '../http/errors.js'
import { Goal } from '../models/index.js'
import { accountsWithBalances } from './balances.js'
import { assertSameRequest, createOnce, hashOf } from './idempotency.js'
import { withUserLock } from './lock.js'
import { todayFor } from './transactions.js'

const find = async (userId, id) => { const g = await Goal.findOne({ _id: id, userId }).lean(); if (!g) throw notFound('Goal'); return g }

export const listGoals = async user => (await Goal.find({ userId: user._id }).sort({ createdAt: 1 }).lean()).map(g => describe(g, todayFor(user)))
export const createGoal = (user, input, key) => withUserLock(user._id, async () =>
  describe(await createOnce(Goal, user._id, key, input, async extra => (await Goal.create({ ...input, ...extra, userId: user._id })).toObject()), todayFor(user)))
export async function updateGoal(user, id, input) {
  const row = await Goal.findOneAndUpdate({ _id: id, userId: user._id }, input, { returnDocument: 'after' }).lean()
  if (!row) throw notFound('Goal')
  return describe(row, todayFor(user))
}
export async function deleteGoal(userId, _id) {
  const { deletedCount } = await Goal.deleteOne({ _id, userId })
  if (!deletedCount) throw notFound('Goal')
}
export const addEntry = (user, id, input, key) => withUserLock(user._id, async () => {
  const today = todayFor(user)
  const goal = await find(user._id, id)
  const requestHash = hashOf(input)
  const replay = key && goal.entries.find(e => e.idempotencyKey === key)
  if (replay) { assertSameRequest(replay, requestHash); return describe(goal, today) }
  if (input.date > today) throw invalid('The date cannot be in the future.', 'date')
  const account = (await accountsWithBalances(user._id)).find(a => String(a._id) === input.accountId)
  if (!account || !isLiquid(account) || account.archived) throw invalid('Choose one of your cash or savings accounts.', 'accountId')
  if (input.kind === 'contribution') {
    const free = Math.max(0, account.freePaise)
    if (input.amountPaise > free) throw invalid(`${account.name} has ${formatInr(free)} that is not reserved yet.`, 'amountPaise')
  } else {
    const held = heldIn(goal.entries, account._id)
    if (input.amountPaise > held) throw invalid(`This goal holds ${formatInr(held)} in ${account.name}.`, 'amountPaise')
  }
  const row = await Goal.findOneAndUpdate({ _id: id, userId: user._id }, { $push: { entries: { ...input, ...(key && { idempotencyKey: key }), requestHash } } }, { returnDocument: 'after' }).lean()
  return describe(row, today)
})
