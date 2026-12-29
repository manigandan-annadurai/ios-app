import { addMonths, monthEnd, monthStart } from '../domain/dates.js'
import { describeBudgets } from '../domain/views.js'
import { invalid, notFound } from '../http/errors.js'
import { Budget, Category } from '../models/index.js'
import { spendingByCategory } from './analytics.js'

export async function listBudgets(userId, month) {
  const [budgets, spending, previousCount] = await Promise.all([
    Budget.find({ userId, month }).lean(), spendingByCategory(userId, monthStart(month), monthEnd(month)), Budget.countDocuments({ userId, month: addMonths(month, -1) })
  ])
  return describeBudgets({ month, budgets, spending, canCopy: previousCount > 0 })
}
export async function saveBudget(userId, { month, categoryId, limitPaise }) {
  if (!await Category.exists({ _id: categoryId, userId, kind: 'expense' })) throw invalid('Choose one of your expense categories.', 'categoryId')
  return Budget.findOneAndUpdate({ userId, month, categoryId }, { limitPaise }, { upsert: true, returnDocument: 'after' }).lean()
}
export async function deleteBudget(userId, _id) {
  const { deletedCount } = await Budget.deleteOne({ _id, userId })
  if (!deletedCount) throw notFound('Budget')
}
// Only fills gaps, so copying twice or after editing never overwrites a limit.
export async function copyBudgets(userId, month) {
  const source = await Budget.find({ userId, month: addMonths(month, -1) }).lean()
  if (!source.length) return
  await Budget.bulkWrite(source.map(b => ({ updateOne: { filter: { userId, month, categoryId: b.categoryId }, update: { $setOnInsert: { limitPaise: b.limitPaise } }, upsert: true } })))
}
