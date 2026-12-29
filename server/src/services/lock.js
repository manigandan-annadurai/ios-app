import { randomUUID } from 'node:crypto'
import { AppError } from '../http/errors.js'
import { Lock } from '../models/index.js'

const LEASE = 15_000
const WAIT = 8_000

// Serialises a user's balance-sensitive writes across requests and processes, without needing a replica set.
export async function withUserLock(userId, work) {
  const token = randomUUID()
  const deadline = Date.now() + WAIT
  for (;;) {
    const now = new Date()
    try {
      await Lock.findOneAndUpdate({ _id: userId, expiresAt: { $lte: now } }, { token, expiresAt: new Date(now.getTime() + LEASE) }, { upsert: true })
      break
    } catch (err) {
      if (err.code !== 11000) throw err // a duplicate key means someone else holds it
      if (Date.now() > deadline) throw new AppError(503, 'busy', 'Another change is still being saved. Try again.')
      await new Promise(resolve => setTimeout(resolve, 15 + Math.random() * 35))
    }
  }
  try { return await work() } finally { await Lock.deleteOne({ _id: userId, token }) }
}
