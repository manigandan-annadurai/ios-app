import { randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { createApp } from '../../src/app.js'
import { clock } from '../../src/config.js'
import { R, TODAY, userHelpers } from '../finance-suite.js'
import { ensureIndexes } from '../../src/models/index.js'

// Later than real time so MongoDB's TTL monitor never removes test sessions.
export { R, TODAY }

export async function startApi() {
  clock.now = () => new Date(`${TODAY}T06:30:00Z`)
  const base = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017'
  await mongoose.connect(base, { dbName: `ledgerly_test_${randomBytes(5).toString('hex')}`, serverSelectionTimeoutMS: 4000 })
  await ensureIndexes()
  const server = createApp().listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  return { origin, stop: async () => { server.closeAllConnections(); server.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect() } }
}

export function client(origin) {
  let cookie = ''
  let csrf = ''
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(`${origin}/api/v1${path}`, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'ledgerly', 'X-CSRF-Token': csrf, cookie, ...headers }
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const text = await res.text()
    const data = res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text
    if (data?.csrfToken) csrf = data.csrfToken
    return { status: res.status, data, headers: res.headers }
  }
  const ok = async (...args) => {
    const r = await call(...args)
    if (r.status >= 400) throw new Error(`${args[0]} ${args[1]} -> ${r.status} ${JSON.stringify(r.data)}`)
    return r.data
  }
  return { call, ok, get cookie() { return cookie } }
}

export async function newUser(origin, { payday = 31 } = {}) {
  const api = client(origin)
  await api.ok('POST', '/auth/register', { name: 'Test User', email: `${randomUUID()}@example.test`, password: 'a-long-test-phrase' })
  if (payday) await api.ok('PATCH', '/me', { paydayDay: payday })
  return userHelpers(api)
}
