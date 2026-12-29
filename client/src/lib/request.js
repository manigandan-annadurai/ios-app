export class ApiError extends Error {
  constructor(message, { status = 0, code = 'network', fields } = {}) {
    super(message)
    Object.assign(this, { status, code, fields })
  }
}
const uuid = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')
// Retrying the same details reuses the key, so a lost response never posts twice. Changed details get a new key.
export function createSubmitKey() {
  let last, key
  return payload => {
    const now = JSON.stringify(payload)
    if (now !== last) { last = now; key = uuid() }
    return key
  }
}
export const toQuery = params => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  return q.size ? `?${q}` : ''
}
