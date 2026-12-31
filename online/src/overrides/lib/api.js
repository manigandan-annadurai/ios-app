// Asks our function on Supabase, which answers the same paths as the web API, for the person who is signed in.
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { ApiError } from '@app/lib/request.js'
import { saveFile } from '@mobile/device/saveFile.js'
import { ledgerUrl, publicKey, supabase } from '../../auth/supabase.js'

export * from '@app/lib/request.js'

async function send(method, path, { body, key, signal } = {}) {
  let res
  try {
    if (!navigator.onLine) throw new TypeError('offline') // renewing a token would keep trying for 25 seconds
    const { data, error } = await supabase.auth.getSession() // renews an old token first
    if (isAuthRetryableFetchError(error)) throw error // still signed in, but the server did not answer
    if (!data.session) throw new ApiError('You are signed out. Sign in again.', { status: 401, code: 'signed_out' })
    res = await fetch(ledgerUrl + path, {
      method, signal, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { Authorization: `Bearer ${data.session.access_token}`, apikey: publicKey, ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(key && { 'Idempotency-Key': key }) }
    })
  } catch (err) {
    if (err.name === 'AbortError' || err instanceof ApiError) throw err
    throw new ApiError(navigator.onLine ? 'The server is not reachable. Try again.' : 'You are offline. Reconnect and try again.')
  }
  if (res.ok) return res
  const error = (await res.json().catch(() => null))?.error
  if (res.status === 401) supabase.auth.signOut({ scope: 'local' }) // back to the sign-in page
  throw new ApiError(error?.message ?? 'The server is not responding. Try again.', { status: res.status, ...error })
}
const json = async (...args) => { const res = await send(...args); return res.status === 204 ? null : res.json() }
export const api = {
  get: (path, signal) => json('GET', path, { signal }), post: (path, body = {}, key) => json('POST', path, { body, key }),
  put: (path, body) => json('PUT', path, { body }), patch: (path, body) => json('PATCH', path, { body }), delete: path => json('DELETE', path),
  async download(path) {
    const res = await send('GET', path)
    return saveFile({ name: /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition'))?.[1] ?? 'transactions', type: res.headers.get('Content-Type'), bytes: new Uint8Array(await res.arrayBuffer()) })
  }
}
