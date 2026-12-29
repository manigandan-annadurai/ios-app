import { ApiError } from './request.js'

export * from './request.js'

const BASE = '/api/v1'
let csrfToken = ''

async function send(path, { method = 'GET', body, key, signal } = {}) {
  let res
  try {
    res = await fetch(BASE + path, {
      method, signal, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(method !== 'GET' && { 'X-Requested-With': 'ledgerly', 'X-CSRF-Token': csrfToken }), ...(key && { 'Idempotency-Key': key })
      }
    })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new ApiError(navigator.onLine ? 'The server is not reachable. Try again.' : 'You are offline. Reconnect and try again.')
  }
  if (res.ok) return res
  const error = (await res.json().catch(() => null))?.error
  if (res.status === 401 && error?.code === 'signed_out') window.dispatchEvent(new Event('session-ended'))
  throw new ApiError(error?.message ?? 'The server is not responding. Try again.', { status: res.status, ...error })
}
async function json(path, options) {
  const res = await send(path, options)
  if (res.status === 204) return null
  const data = await res.json()
  if (data?.csrfToken) csrfToken = data.csrfToken
  return data
}
export const api = {
  get: (path, signal) => json(path, { signal }),
  post: (path, body = {}, key) => json(path, { method: 'POST', body, key }),
  put: (path, body) => json(path, { method: 'PUT', body }),
  patch: (path, body) => json(path, { method: 'PATCH', body }),
  delete: path => json(path, { method: 'DELETE' }),
  async download(path) {
    const res = await send(path)
    const url = URL.createObjectURL(await res.blob())
    const link = Object.assign(document.createElement('a'), { href: url, download: /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition'))?.[1] ?? 'export.csv' })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}
