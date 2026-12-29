import mongoose from 'mongoose'

const HIDDEN = new Set(['_id', '__v', 'userId', 'idempotencyKey', 'requestHash', 'passwordHash'])
// Turns lean documents into API objects: `_id` becomes `id` and internals are dropped.
export function present(value) {
  if (value instanceof mongoose.Types.ObjectId) return String(value)
  if (value instanceof Date || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(present)
  const result = value._id ? { id: String(value._id) } : {}
  for (const [key, item] of Object.entries(value)) if (!HIDDEN.has(key)) result[key] = present(item)
  return result
}
