import { timingSafeEqual } from 'node:crypto'
import { config } from '../config.js'
import { findSession } from '../services/auth.js'
import { AppError } from './errors.js'

const COOKIE = config.production ? '__Host-ledgerly_sid' : 'ledgerly_sid'
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' }
export const setCookie = (res, token) => res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.sessionDays * 86_400_000 })
export const clearCookie = res => res.clearCookie(COOKIE, cookieOptions)

const readCookie = req => (req.headers.cookie ?? '').split(';').map(p => p.trim()).find(p => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
export async function loadSession(req, _res, next) {
  const found = await findSession(readCookie(req))
  if (found) { req.session = found.session; req.user = found.user; req.userId = found.user._id }
  next()
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])
const same = (a = '', b = '') => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
export function protectWrites(req, _res, next) {
  if (SAFE.has(req.method)) return next()
  const refuse = () => new AppError(403, 'csrf', 'This request could not be verified. Refresh the page and try again.')
  const origin = req.get('Origin')
  if (origin && origin !== config.clientOrigin) {
    let host
    try { host = new URL(origin).host } catch { throw refuse() }
    if (host !== req.get('Host')) throw refuse()
  }
  // Other sites cannot send this header without a CORS preflight, which is never granted. It covers sign-in.
  if (req.get('X-Requested-With') !== 'ledgerly') throw refuse()
  if (req.session && !['/auth/login', '/auth/register'].includes(req.path)) {
    const sent = Buffer.from(req.get('X-CSRF-Token') ?? '').toString('utf8')
    if (Buffer.byteLength(sent) !== Buffer.byteLength(req.session.csrfToken) || !same(sent, req.session.csrfToken)) throw refuse()
  }
  next()
}
export function requireUser(req, _res, next) {
  if (!req.user) throw new AppError(401, 'signed_out', 'Sign in to continue.')
  next()
}
