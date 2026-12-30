import argon2 from 'argon2'
import { createHash, randomBytes } from 'node:crypto'
import { clock, config } from '../config.js'
import { AppError, conflict } from '../http/errors.js'
import { Session, Throttle, User } from '../models/index.js'
import { createDefaultCategories } from './categories.js'

const HASH = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 }
const sha = text => createHash('sha256').update(text).digest('hex')
export const hashPassword = password => argon2.hash(password, HASH)
let decoy
const WINDOW = 15 * 60_000

// Counts first and checks after, so parallel guesses cannot slip past the limit.
async function hit(key, limit) {
  const now = clock.now()
  const id = sha(key)
  await Throttle.deleteOne({ _id: id, expiresAt: { $lte: now } })
  const bump = () => Throttle.findOneAndUpdate({ _id: id }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + WINDOW) } }, { upsert: true, returnDocument: 'after' })
  const row = await bump().catch(err => { if (err.code === 11000) return bump(); throw err })
  if (row.count > limit) throw new AppError(429, 'throttled', 'Too many attempts. Wait 15 minutes and try again.')
}

export async function register({ name, email, password }, ip) {
  await hit(`register:${ip}`, 20)
  if (await User.exists({ email })) throw conflict('An account with this email already exists. Sign in instead.', 'email_taken')
  const passwordHash = await hashPassword(password)
  let user
  try {
    user = await User.create({ name, email, passwordHash, timezone: config.timezone, currency: config.currency })
  } catch (err) {
    if (err.code === 11000) throw conflict('An account with this email already exists. Sign in instead.', 'email_taken')
    throw err
  }
  await createDefaultCategories(user._id)
  return user
}

export async function login({ email, password }, ip) {
  await hit(`login-ip:${ip}`, 50)
  await hit(`login:${ip}:${email}`, 5)
  const user = await User.findOne({ email })
  // Unknown emails do the same work, so response time does not reveal who has an account.
  decoy ??= hashPassword(randomBytes(16).toString('hex'))
  const ok = await argon2.verify(user?.passwordHash ?? await decoy, password)
  if (!user || !ok) throw new AppError(401, 'bad_credentials', 'The email or password is not correct.')
  await Throttle.deleteOne({ _id: sha(`login:${ip}:${email}`) })
  return user
}

export async function startSession(userId) {
  const token = randomBytes(32).toString('base64url')
  const session = await Session.create({
    userId, tokenHash: sha(token), csrfToken: randomBytes(24).toString('base64url'),
    expiresAt: new Date(clock.now().getTime() + config.sessionDays * 86_400_000)
  })
  return { token, session }
}
export async function findSession(token) {
  if (!token) return null
  const session = await Session.findOne({ tokenHash: sha(token), expiresAt: { $gt: clock.now() } }).lean()
  const user = session && await User.findById(session.userId).lean()
  return user ? { session, user } : null
}
export const endSession = id => Session.deleteOne({ _id: id })
export const publicUser = u => ({
  id: String(u._id), name: u.name, email: u.email, timezone: u.timezone, currency: u.currency,
  paydayDay: u.paydayDay, theme: u.theme, hideAmounts: u.hideAmounts, largeAmounts: Boolean(u.largeAmounts), onboarded: Boolean(u.onboardedAt)
})
