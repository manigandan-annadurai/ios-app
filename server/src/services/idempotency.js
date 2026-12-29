import { createHash } from 'node:crypto'
import { AppError, conflict } from '../http/errors.js'

export const hashOf = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function idempotencyKey(req, _res, next) {
  const key = req.get('Idempotency-Key')
  if (key && !/^[\w:-]{8,80}$/.test(key)) throw new AppError(400, 'bad_idempotency_key', 'The Idempotency-Key header is not valid.')
  req.idempotencyKey = key || undefined
  next()
}
export function assertSameRequest(existing, hash) {
  if (existing.requestHash !== hash) throw conflict('This submission key was already used for different details.', 'idempotency_mismatch')
}
// Runs inside the user lock: a retry returns the first result instead of creating a second record.
export async function createOnce(Model, userId, key, input, create) {
  const requestHash = hashOf(input)
  if (key) {
    const existing = await Model.findOne({ userId, idempotencyKey: key }).lean()
    if (existing) { assertSameRequest(existing, requestHash); return existing }
  }
  return create(key ? { idempotencyKey: key, requestHash } : {})
}
