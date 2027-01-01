// The online edition's only way to the records: it answers the same paths as the web API, for the person who is signed in.
import { answer } from '@mobile/local/router.js'
import { AppError } from '@server/http/errors.js'
import { asPerson } from './postgres.js'
import { answerReceipt, dropReceipt, LARGEST_PHOTO } from './receipts.js'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, idempotency-key, x-client-info', 'Access-Control-Expose-Headers': 'content-disposition', 'Access-Control-Max-Age': '86400' }
const HEADERS = { ...CORS, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const LARGEST = 100_000 // characters; a transaction with every field filled in needs a few thousand
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'Content-Type': 'application/json' } })
const problem = (status, code, message, fields) => json(status, { error: { code, message, fields } })
const SIGNED_OUT = [401, 'signed_out', 'You are signed out. Sign in again.']

// verify(token) answers who signed in, or throws. files keeps the receipt photos. begin(work) runs work(query) in one all-or-nothing transaction.
export const createHandler = ({ verify, begin, files }) => async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  let claims
  const token = /^Bearer (.+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1] ?? ''
  try { claims = await verify(token) } catch { return problem(...SIGNED_OUT) }
  if (!claims?.sub || !claims.session_id || claims.role !== 'authenticated') return problem(...SIGNED_OUT)
  try {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^(\/functions\/v1)?\/ledger(?=\/)/, '')
    let body
    if (req.method !== 'GET') {
      const text = await req.text()
      if (text.length > (path.endsWith('/receipt') ? LARGEST_PHOTO : LARGEST)) return problem(413, 'too_large', 'The request is too large.')
      try { body = text ? JSON.parse(text) : undefined } catch { return problem(400, 'bad_json', 'The request is not valid JSON.') }
    }
    const key = req.headers.get('Idempotency-Key')?.slice(0, 100) || undefined
    const inLedger = async (work, writes = req.method !== 'GET') => {
      const { signedOut, result } = await begin(query => asPerson(query, claims, { writes }, work))
      if (signedOut) throw new AppError(...SIGNED_OUT)
      return result
    }
    // Photos only look at the records and never change them, so they do not have to wait for pages that are still loading.
    const photo = { method: req.method, path, body, owner: claims.sub, who: { token, apikey: req.headers.get('apikey') }, files, inLedger: work => inLedger(work, false) }
    let result = await answerReceipt(photo)
    if (result === undefined) {
      result = await inLedger(db => answer(db, req.method, path + url.search, { body, key }))
      await dropReceipt(photo)
    }
    if (result === null) return new Response(null, { status: 204, headers: HEADERS })
    const known = user => ({ ...user, id: claims.sub, email: claims.email })
    if (result.user) return json(200, { user: known(result.user) })
    if (result.id === 'device') return json(200, known(result))
    if (path.startsWith('/transactions/export.')) return new Response(result.bytes ?? result.text, { headers: { ...HEADERS, 'Content-Type': result.type, 'Content-Disposition': `attachment; filename="${result.name}"` } })
    return json(req.method === 'POST' ? 201 : 200, result)
  } catch (err) {
    if (err.status) return problem(err.status, err.code, err.message, err.fields)
    // Name, code and place only. A message from the database can hold what someone typed.
    console.error('Unhandled error', err?.name, err?.code, String(err?.stack).split('\n').find(line => line.includes('at ')))
    if (err?.code === '57014') return problem(503, 'busy', 'The server is busy. Try again.') // it waited too long for other work of the same person
    return problem(500, 'internal', 'Something went wrong on our side. Try again.')
  }
}
