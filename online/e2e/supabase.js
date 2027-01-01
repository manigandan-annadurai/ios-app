// Answers like Supabase Auth, for the calls these pages make. It keeps its people in memory, so each test has its own.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
const part = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const LEDGER = 'http://127.0.0.1:5197'
// share: the state of another page, to open a second device of the same people.
export async function fakeSupabase(page, share) {
  const people = share?.people ?? new Map(), calls = share?.calls ?? []
  const view = p => ({ id: p.id, aud: 'authenticated', role: 'authenticated', email: p.email, user_metadata: { name: p.name }, app_metadata: {}, identities: [], created_at: '2026-12-31T00:00:00Z' })
  const session = p => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    return { access_token: `${part({ alg: 'none' })}.${part({ sub: p.id, email: p.email, role: 'authenticated', exp })}.x`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `r-${p.id}`, user: view(p) }
  }
  const pass = async (person, method, path, body, key) => {
    person.claims ??= fetch(`${LEDGER}/register`, { method: 'POST', body: JSON.stringify(person) }).then(res => res.json()) // once, also when asked twice at the same time
    return fetch(LEDGER + path, { method, body, headers: { Authorization: `Bearer ${JSON.stringify(await person.claims)}`, ...(key && { 'Idempotency-Key': key }) } })
  }
  const CODE = '407218'
  const state = share ?? { people, calls, CODE, down: false, confirm: true }
  await page.route('http://supabase.test/**', async route => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (state.down) return route.abort()
    if (req.url().includes('/functions/v1/ledger')) {
      if (state.ledgerDown) return route.abort()
      if (state.signedOut) return route.fulfill({ status: 401, headers: CORS, contentType: 'application/json', body: '{"error":{"code":"signed_out","message":"You are signed out. Sign in again."}}' })
      const { sub } = JSON.parse(Buffer.from(req.headers().authorization.split('.')[1], 'base64url'))
      const person = [...people.values()].find(p => p.id === sub)
      if (!person) return answer(401, { error: { code: 'signed_out', message: 'You are signed out. Sign in again.' } }) // deleted meanwhile
      const res = await pass(person, req.method(), new URL(req.url()).pathname + new URL(req.url()).search, req.postData() ?? undefined, req.headers()['idempotency-key'])
      if (state.loseAnswer && req.method() === 'POST') { state.loseAnswer = false; return route.abort() } // saved, but the page never hears of it
      return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) })
    }
    const url = new URL(req.url()), body = req.postDataJSON() ?? {}, path = url.pathname.replace(/^\/(auth|rest)\/v1\//, '')
    calls.push({ path, body, scope: url.searchParams.get('scope') })
    const answer = (status, json) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: json === undefined ? '' : JSON.stringify(json) })
    const fail = (status, code) => answer(status, { code: status, error_code: code, msg: `developer words for ${code}` })
    const signedIn = () => { const token = req.headers().authorization?.split('.')[1]; return token && [...people.values()].find(p => p.id === JSON.parse(Buffer.from(token, 'base64url')).sub) }
    const person = people.get(body.email)
    if (path === 'signup') {
      if (person && !state.confirm) return fail(422, 'user_already_exists')
      if (!person) people.set(body.email, { id: crypto.randomUUID(), email: body.email, password: body.password, name: body.data.name, confirmed: !state.confirm })
      return answer(200, state.confirm ? view(people.get(body.email)) : session(people.get(body.email)))
    }
    if (path === 'verify') {
      if (!person || body.token !== CODE) return fail(403, 'otp_expired')
      person.confirmed = true
      return answer(200, session(person))
    }
    if (path === 'token') {
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const known = !state.revoked && [...people.values()].find(p => `r-${p.id}` === body.refresh_token)
        return known ? answer(200, session(known)) : fail(400, 'refresh_token_not_found')
      }
      if (!person || person.password !== body.password) return fail(400, 'invalid_credentials')
      return person.confirmed ? answer(200, session(person)) : fail(400, 'email_not_confirmed')
    }
    if (path === 'recover' || path === 'resend') return answer(200, {})
    if (path === 'user') {
      const me = signedIn()
      if (req.method() === 'GET') return answer(200, view(me))
      if (me.password === body.password) return fail(422, 'same_password')
      me.password = body.password
      return answer(200, view(me))
    }
    if (path === 'logout') return answer(204)
    if (path === 'rpc/delete_my_account') { people.delete(signedIn().email); return answer(204) }
    return answer(500, { msg: `not expected: ${path}` })
  })
  // Asks the cloud function directly, to prepare records.
  state.ledger = async (email, method, path, body) => {
    const res = await pass(people.get(email), method, `/functions/v1/ledger${path}`, body && JSON.stringify(body))
    if (!res.ok) throw new Error(`${method} ${path}: ${await res.text()}`)
    return res.status === 204 ? null : res.json()
  }
  state.link = email => { const s = session(people.get(email)); return `/#access_token=${s.access_token}&expires_in=3600&expires_at=${s.expires_at}&refresh_token=r&token_type=bearer&type=recovery` }
  return state
}
