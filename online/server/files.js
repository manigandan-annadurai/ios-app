// The receipt photos in Supabase Storage. Every call carries the sign-in of the person who asks, so the owner rules of the
// bucket (supabase/migrations) decide, and this function needs no key of its own.
const BUCKET = 'receipts'
export function createFiles({ url, timeout = 10_000 }) {
  async function ask(method, path, { token, apikey }, { body, headers, missing } = {}) {
    const res = await fetch(`${url}/storage/v1/object/${path}`, { method, body, headers: { Authorization: `Bearer ${token}`, ...(apikey && { apikey }), ...headers }, signal: AbortSignal.timeout(timeout) })
    if (res.ok) return res
    const said = await res.json().catch(() => null)
    if (missing && (res.status === 404 || said?.statusCode === '404')) return null // Storage sends 400 for a missing file, with the real number inside
    throw Object.assign(new Error('Storage refused'), { code: `storage ${res.status}` })
  }
  return {
    put: async (name, bytes, who) => { await ask('POST', `${BUCKET}/${name}`, who, { body: bytes, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=0', 'x-upsert': 'true' } }) },
    get: async (name, who) => { const res = await ask('GET', `authenticated/${BUCKET}/${name}`, who, { missing: true }); return res && new Uint8Array(await res.arrayBuffer()) },
    remove: async (names, who) => { await ask('DELETE', BUCKET, who, { body: JSON.stringify({ prefixes: names }), headers: { 'Content-Type': 'application/json' } }) }
  }
}
