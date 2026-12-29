import { categoryKey as keyOf, DEFAULT_CATEGORIES } from '../domain/categories.js'
import { conflict, notFound } from '../http/errors.js'
import { Budget, Category, Commitment, Transaction } from '../models/index.js'

export const createDefaultCategories = userId => Category.bulkWrite(
  Object.entries(DEFAULT_CATEGORIES).flatMap(([kind, rows]) => rows.map(([name, icon]) => ({
    updateOne: { filter: { userId, kind, nameKey: keyOf(name) }, update: { $setOnInsert: { name, icon, archived: false } }, upsert: true }
  }))))
export const listCategories = userId => Category.find({ userId }).sort({ kind: 1, archived: 1, createdAt: 1, _id: 1 }).lean()

const named = async work => {
  try { return await work() } catch (err) {
    if (err.code === 11000) throw conflict('A category with this name already exists.', 'duplicate')
    throw err
  }
}
export const createCategory = (userId, input) => named(async () => (await Category.create({ ...input, userId, nameKey: keyOf(input.name) })).toObject())
export async function updateCategory(userId, _id, input) {
  const row = await named(() => Category.findOneAndUpdate({ _id, userId }, { ...input, ...(input.name && { nameKey: keyOf(input.name) }) }, { returnDocument: 'after' }).lean())
  if (!row) throw notFound('Category')
  return row
}
// History must keep its category, so anything in use can only be archived.
export async function deleteCategory(userId, _id) {
  if (!await Category.exists({ _id, userId })) throw notFound('Category')
  const used = await Promise.all([Transaction, Budget, Commitment].map(M => M.exists({ userId, categoryId: _id })))
  if (used.some(Boolean)) throw conflict('This category is in use. Archive it instead to keep your history.', 'in_use')
  await Category.deleteOne({ _id, userId })
}
