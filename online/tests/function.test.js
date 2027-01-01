import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { after, before, test } from 'node:test'
import { openCloud } from './cloud.js'
const { financeSuite, R, TODAY, userHelpers } = await import('../../server/tests/finance-suite.js')
const { createHandler } = await import('../server/handler.js')
const { createFiles } = await import('../server/files.js')
const { openDatabase } = await import('../../mobile/src/local/database.js')
const { clock } = await import('../../mobile/src/local/ledger.js')
const { request } = await import('../../mobile/src/local/router.js')

clock.now = () => new Date(`${TODAY}T06:30:00Z`)
let cloud
before(async () => { cloud = await openCloud() })
after(() => cloud.close())

const must = call => async (...args) => { const r = await call(...args); if (r.status >= 400) throw new Error(`${args[0]} ${args[1]} -> ${r.status} ${JSON.stringify(r.data)}`); return r.data }
async function newUser({ payday = 31, name } = {}) {
  const claims = await cloud.register(name)
  const call = (...args) => cloud.call(claims, ...args)
  const ok = must(call)
  if (payday) await ok('PATCH', '/me', { paydayDay: payday })
  return { ...await userHelpers({ call, ok }), claims }
}
// Every rule that is checked on the phone and on the web server, here through the function and Postgres.
financeSuite(newUser)

test('only a signed-in person gets an answer', async () => {
  const u = await newUser()
  const refused = async (claims, why) => assert.deepEqual([(await cloud.call(claims, 'GET', '/accounts')).status, (await cloud.call(claims, 'GET', '/accounts')).data.error.code], [401, 'signed_out'], why)
  await refused(null, 'no token')
  await refused({ ...u.claims, role: 'anon' }, 'the public key')
  await refused({ ...u.claims, session_id: undefined }, 'no session')
  await refused({ ...u.claims, session_id: crypto.randomUUID() }, 'a session that does not exist')
  await refused({ ...u.claims, sub: (await newUser()).claims.sub }, 'the session of someone else')
  assert.equal((await u.call('GET', '/accounts')).status, 200)
  await cloud.sql`delete from auth.sessions where id = ${u.claims.session_id}`
  await refused(u.claims, 'signed out on all devices')
})
test('one person never reaches the records of another', async () => {
  const [priya, arun] = [await newUser(), await newUser({ name: 'Arun' })]
  const [bank, own] = [await priya.account('Bank', 'savings', R(5000)), await arun.account('Own', 'savings', R(10))]
  const spent = { type: 'expense', amountPaise: R(10), accountId: bank.id, categoryId: priya.cat('Dining'), method: 'upi' }
  const paid = await priya.post(spent)
  const goal = await priya.ok('POST', '/goals', { name: 'Trip', targetPaise: R(100) })
  const rent = await priya.ok('POST', '/commitments', { name: 'Rent', kind: 'rent', amountPaise: R(12), categoryId: priya.cat('Rent & home'), accountId: bank.id, dayOfMonth: 12, firstMonth: '2037-03' })
  const [bill] = (await priya.ok('GET', '/bills')).occurrences
  const mine = { ...spent, accountId: own.id, categoryId: arun.cat('Dining'), date: TODAY }
  for (const [status, method, path, body] of [
    [404, 'GET', `/accounts/${bank.id}`], [404, 'DELETE', `/accounts/${bank.id}`], [404, 'PUT', `/accounts/${bank.id}`, { name: 'Mine', type: 'savings', openingPaise: 1 }],
    [404, 'GET', `/transactions/${paid.id}`], [404, 'DELETE', `/transactions/${paid.id}`], [404, 'PUT', `/transactions/${paid.id}`, { ...mine, version: 1 }],
    [404, 'DELETE', `/goals/${goal.id}`], [404, 'DELETE', `/commitments/${rent.id}`], [404, 'POST', `/commitments/${rent.id}/stop`], [404, 'PATCH', `/occurrences/${bill.id}`, { skipped: true }],
    [404, 'POST', `/occurrences/${bill.id}/payments`, { amountPaise: 100, accountId: own.id, date: TODAY }], [404, 'PATCH', `/categories/${priya.cat('Dining')}`, { name: 'Mine' }],
    [422, 'POST', '/transactions', { ...mine, accountId: bank.id }], [422, 'POST', '/transactions', { ...mine, categoryId: priya.cat('Dining') }],
    [422, 'PUT', '/budgets', { month: '2037-03', categoryId: priya.cat('Dining'), limitPaise: 100 }]
  ]) assert.equal((await arun.call(method, path, body)).status, status, `${method} ${path}`)
  assert.deepEqual([(await arun.ok('GET', '/transactions')).count, Object.keys(await arun.accounts()), (await arun.ok('GET', '/bills')).occurrences.length], [0, ['Own'], 0])
  assert.deepEqual([(await priya.accounts()).Bank.balancePaise, (await priya.ok('GET', '/transactions')).count], [R(4990), 1])
})
test('the name, email and settings of the person come back, and nothing internal does', async () => {
  const u = await newUser({ payday: null })
  const { user } = await u.ok('GET', '/auth/session')
  assert.deepEqual([user.id, user.name, user.email, user.onboarded], [u.claims.sub, 'Priya', 'priya@example.com', false])
  const input = { paydayDay: 1, accounts: [{ name: 'Bank', type: 'savings', openingPaise: R(100) }], commitments: [{ name: 'Rent', kind: 'rent', amountPaise: R(10), dayOfMonth: 5, accountIndex: 0 }] }
  const done = await u.ok('POST', '/onboarding', input)
  assert.deepEqual([done.onboarded, done.email, (await u.call('POST', '/onboarding', input)).status], [true, 'priya@example.com', 409])
  assert.equal((await u.ok('PATCH', '/me', { theme: 'dark' })).email, 'priya@example.com')
  for (const path of ['/accounts', '/categories', '/transactions', '/bills', '/overview', '/goals', '/budgets']) assert.doesNotMatch(JSON.stringify(await u.ok('GET', path)), /ownerId|requestHash|idempotencyKey|nameKey/, path)
})
test('a refused change leaves nothing behind, and two at once cannot both take the last money', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(100))
  const goal = await u.ok('POST', '/goals', { name: 'Trip', targetPaise: R(1000) })
  const put = () => u.call('POST', `/goals/${goal.id}/entries`, { kind: 'contribution', amountPaise: R(80), accountId: bank.id, date: TODAY })
  assert.deepEqual((await Promise.all([put(), put()])).map(r => r.status).sort(), [201, 422])
  const input = { type: 'expense', amountPaise: R(5), accountId: bank.id, categoryId: u.cat('Dining'), date: TODAY }
  const same = await Promise.all([1, 2, 3].map(() => u.post(input, 'one-tap')))
  assert.deepEqual([new Set(same.map(t => t.id)).size, (await u.ok('GET', '/transactions')).count], [1, 1])
})
test('files, odd requests and faults are answered safely', async t => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(5000))
  await u.post({ type: 'expense', amountPaise: R(10), accountId: bank.id, categoryId: u.cat('Dining'), merchant: `O'Neil? "Café" 100%`, note: 'மதிய உணவு' })
  assert.equal((await u.ok('GET', `/transactions?q=${encodeURIComponent("o'neil? \"café\" 100%")}`)).count, 1)
  assert.equal((await u.ok('GET', '/transactions?q=%25%25')).count, 0)
  const csv = await u.ok('GET', '/transactions/export.csv'), book = await u.ok('GET', '/transactions/export.xlsx')
  assert.deepEqual([...csv.bytes.slice(0, 3)], [0xef, 0xbb, 0xbf])
  assert.match(new TextDecoder().decode(csv.bytes), /மதிய உணவு/)
  assert.deepEqual([book.name, String.fromCharCode(...book.bytes.slice(0, 2))], [`transactions-${TODAY}.xlsx`, 'PK'])
  assert.equal((await u.call('GET', '/nothing')).status, 404)
  assert.equal((await u.call('POST', '/transactions', '{')).status, 400)
  assert.equal((await u.call('POST', '/transactions', JSON.stringify({ note: 'x'.repeat(200_000) }))).status, 413)
  const before = await cloud.handler(new Request('https://x.supabase.co/functions/v1/ledger/me', { method: 'OPTIONS' }))
  assert.deepEqual([before.status, before.headers.get('Access-Control-Allow-Origin')], [204, '*'])
  // A fault inside is logged without the words someone typed.
  const logged = t.mock.method(console, 'error', () => {})
  await cloud.sql`alter table ledger.goals add constraint "always fails" check (name <> 'secret plan')`
  const fault = await u.call('POST', '/goals', { name: 'secret plan', targetPaise: 100 })
  await cloud.sql`alter table ledger.goals drop constraint "always fails"`
  assert.deepEqual([fault.status, fault.data.error.message], [500, 'Something went wrong on our side. Try again.'])
  assert.equal(logged.mock.callCount(), 1)
  assert.doesNotMatch(JSON.stringify(logged.mock.calls[0].arguments), /secret/)
})

const jpeg = (...rest) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, ...rest]).toString('base64')}`
test('a receipt photo is private, follows its transaction and goes with the account', async t => {
  const [priya, arun] = [await newUser(), await newUser({ name: 'Arun' })]
  const spend = async u => { const bank = await u.account('Bank', 'savings', R(5000)); return () => u.post({ type: 'expense', amountPaise: R(10), accountId: bank.id, categoryId: u.cat('Dining'), date: TODAY }) }
  const [add, other] = [await spend(priya), await spend(arun)]
  const [paid, second, own] = [await add(), await add(), await other()]
  const path = id => `/transactions/${id}/receipt`
  const files = u => [...cloud.blobs.keys()].filter(n => n.startsWith(u.claims.sub)).length
  assert.equal(await priya.ok('GET', path(paid.id)), null)
  await priya.ok('PUT', path(paid.id), { image: jpeg(1) })
  await priya.ok('PUT', path(paid.id), { image: jpeg(2, 3) }) // replaced
  assert.deepEqual(await priya.ok('GET', path(paid.id)), { image: jpeg(2, 3) })
  const marked = async u => (await u.ok('GET', '/transactions')).items.filter(x => x.hasReceipt).map(x => x.id)
  assert.deepEqual([await marked(priya), await marked(arun), files(priya)], [[paid.id], [], 1])
  assert.deepEqual((await priya.ok('GET', '/overview')).recent.filter(x => x.hasReceipt).length, 1)

  assert.equal(await arun.ok('GET', path(paid.id)), null)
  assert.equal((await arun.call('PUT', path(paid.id), { image: jpeg(9) })).status, 404)
  await arun.ok('DELETE', path(paid.id)); await arun.ok('DELETE', '/receipts')
  assert.equal(files(priya), 1)
  for (const image of ['', 'data:image/png;base64,AAAA', 'data:image/jpeg;base64,AAAA', jpeg().replace('/9j', '<b>'), null]) assert.equal((await priya.call('PUT', path(paid.id), { image })).status, 422, String(image))
  assert.equal((await priya.call('PUT', path(paid.id), { image: `data:image/jpeg;base64,${'A'.repeat(1_100_000)}` })).status, 413)
  assert.equal((await cloud.call(null, 'GET', path(paid.id))).status, 401)

  await priya.ok('PUT', path(second.id), { image: jpeg(4) })
  await priya.ok('DELETE', `/transactions/${second.id}`)
  assert.equal(files(priya), 1)
  // The transaction is gone even when its photo cannot be deleted at that moment.
  const third = await add(); await priya.ok('PUT', path(third.id), { image: jpeg(5) })
  const logged = t.mock.method(console, 'error', () => {})
  const broken = t.mock.method(cloud.files, 'remove', async () => { throw Object.assign(new Error('x'), { code: 'storage 500' }) })
  assert.equal((await priya.call('DELETE', `/transactions/${third.id}`)).status, 204)
  broken.mock.restore(); logged.mock.restore()
  assert.equal(files(priya), 2)
  await arun.ok('PUT', path(own.id), { image: jpeg(6) })
  await priya.ok('DELETE', '/receipts')
  assert.deepEqual([files(priya), files(arun)], [0, 1])
})
test('going around the function does not open the photos of others', async () => {
  const [priya, arun] = [await newUser(), await newUser({ name: 'Arun' })]
  const bank = await priya.account('Bank', 'savings', R(5000))
  const { id } = await priya.post({ type: 'expense', amountPaise: R(10), accountId: bank.id, categoryId: priya.cat('Dining'), date: TODAY })
  const who = u => ({ token: JSON.stringify(u.claims) }), name = `${priya.claims.sub}/${id}.jpg`
  const bytes = new Uint8Array([0xff, 0xd8])
  await cloud.files.put(name, bytes, who(priya))
  await assert.rejects(cloud.files.put(name, bytes, who(arun)), { code: '42501' })
  for (const made of [`${arun.claims.sub}/${id}.jpg`, `${arun.claims.sub}/x.jpg`, 'x.jpg']) await assert.rejects(cloud.files.put(made, bytes, who(arun)), { code: '42501' }, made)
  for (const made of [`${priya.claims.sub}/${id}.png`, `${priya.claims.sub}/${id}.jpg/more`, `${priya.claims.sub}/${'a'.repeat(24)}.jpg`]) await assert.rejects(cloud.files.put(made, bytes, who(priya)), { code: '42501' }, made)
  await cloud.files.remove([name], who(arun))
  assert.deepEqual([await cloud.files.get(name, who(arun)), (await cloud.files.get(name, who(priya)))?.length], [null, 2])
  await cloud.sql`delete from auth.sessions where id = ${priya.claims.session_id}`
  assert.equal(await cloud.files.get(name, who(priya)), null, 'signed out on all devices')
})
test('photos do not wait for pages that are loading, and a long wait says so', async t => {
  t.mock.method(console, 'error', () => {})
  const locks = []
  const begin = work => work(async text => { if (/pg_advisory/.test(text)) { locks.push(/_shared/.test(text)); throw Object.assign(new Error('x'), { code: '57014' }) } return [{ yes: 1 }] })
  const handler = createHandler({ verify: async () => ({ sub: 'a', session_id: 'b', role: 'authenticated' }), begin, files: {} })
  for (const [method, path] of [['DELETE', '/receipts'], ['PUT', `/transactions/${'a'.repeat(24)}/receipt`], ['DELETE', `/transactions/${'a'.repeat(24)}`]]) {
    const answer = await handler(new Request(`http://localhost${path}`, { method, headers: { Authorization: 'Bearer x' }, body: method === 'PUT' ? JSON.stringify({ image: jpeg(1) }) : undefined }))
    assert.deepEqual([answer.status, (await answer.json()).error.code], [503, 'busy'])
  }
  assert.deepEqual(locks, [true, true, false])
})
test('the calls to Supabase Storage', async () => {
  const seen = []
  const server = createServer(async (req, res) => {
    let size = 0; for await (const part of req) size += part.length
    seen.push([req.method, req.url, req.headers.authorization, req.headers.apikey, req.headers['x-upsert'], size])
    if (req.url.endsWith('/none.jpg')) return res.writeHead(400).end('{"statusCode":"404","error":"not_found"}')
    if (req.url.endsWith('/bad.jpg')) return res.writeHead(403).end('{"statusCode":"403"}')
    res.end(req.method === 'GET' ? Buffer.from([1, 2, 3]) : '{}')
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const files = createFiles({ url: `http://127.0.0.1:${server.address().port}` }), who = { token: 'T', apikey: 'K' }
  await files.put('me/a.jpg', new Uint8Array(5), who)
  assert.deepEqual([...await files.get('me/a.jpg', who)], [1, 2, 3])
  assert.equal(await files.get('me/none.jpg', who), null)
  await files.remove(['me/a.jpg'], who)
  await assert.rejects(files.get('me/bad.jpg', who), { code: 'storage 403' })
  server.close()
  assert.deepEqual(seen.slice(0, 4), [['POST', '/storage/v1/object/receipts/me/a.jpg', 'Bearer T', 'K', 'true', 5], ['GET', '/storage/v1/object/authenticated/receipts/me/a.jpg', 'Bearer T', 'K', undefined, 0], ['GET', '/storage/v1/object/authenticated/receipts/me/none.jpg', 'Bearer T', 'K', undefined, 0], ['DELETE', '/storage/v1/object/receipts', 'Bearer T', 'K', undefined, 25]])
})

// The phone's own database, answering in the same shape.
async function phone() {
  const db = new DatabaseSync(':memory:')
  const script = async sql => { db.exec(sql) }
  const database = await openDatabase({ all: async (sql, v) => db.prepare(sql).all(...v).map(r => ({ ...r })), run: async (sql, v) => { db.prepare(sql).run(...v) }, script, begin: () => script('BEGIN'), commit: () => script('COMMIT'), rollback: () => script('ROLLBACK') })
  return async (method, path, body, headers = {}) => {
    try {
      const data = await request(database, method, path, { body, key: headers['Idempotency-Key'] })
      return { status: data === null ? 204 : method === 'POST' ? 201 : 200, data }
    } catch (err) { if (!err.status) throw err; return { status: err.status, data: { error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) } } } }
  }
}
test('phone and cloud give the same answers through hundreds of random changes', async t => {
  let seed = Number(process.env.SEED ?? 20261231)
  const random = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n }
  const pick = list => list[random(list.length)]
  const claims = await cloud.register('Me')
  const sides = [await phone(), (...args) => cloud.call(claims, ...args)]
  // Each side makes its own ids, so an id is known by when it first appeared.
  const names = [new Map(), new Map()], real = [[], []]
  const plain = (data, i) => JSON.parse(JSON.stringify(data ?? null).replace(/"([a-f\d]{24})"/g, (_, id) => { if (!names[i].has(id)) { names[i].set(id, `#${names[i].size}`); real[i].push(id) } return `"${names[i].get(id)}"` }))
  const own = (value, i) => value === undefined ? undefined : JSON.parse(JSON.stringify(value).replace(/#(\d+)/g, (_, n) => real[i][n]))
  let compared = 0
  async function both(method, path, body, headers) {
    const [a, b] = await Promise.all(sides.map(async (call, i) => { const r = await call(method, own(path, i), own(body, i), headers); return { status: r.status === 201 ? 200 : r.status, data: plain(r.data, i) } }))
    for (const side of [a, b]) if (side.data?.user) side.data.user = { ...side.data.user, id: 0, email: 0, name: 0 }
    for (const side of [a, b]) if (side.data && 'onboarded' in side.data) Object.assign(side.data, { id: 0, email: 0, name: 0 })
    assert.deepEqual(b, a, `${method} ${path} ${JSON.stringify(body)}`)
    compared++
    return a.status < 400 ? a.data : null
  }
  const cats = await both('GET', '/categories')
  const [expense, income] = ['expense', 'income'].map(k => cats.filter(c => c.kind === k).map(c => c.id))
  const day = () => `2037-0${pick([1, 2, 2, 3])}-0${1 + random(9)}`
  const accounts = [], cards = [], spent = [], all = [], goals = [], plans = []
  await both('POST', '/onboarding', { paydayDay: 28, accounts: [{ name: 'Bank', type: 'savings', openingPaise: R(90000) }, { name: 'Cash', type: 'cash', openingPaise: R(900) }], commitments: [{ name: 'Rent', kind: 'rent', amountPaise: R(9000), dayOfMonth: 5, accountIndex: 0 }] })
  accounts.push(...(await both('GET', '/accounts')).map(a => a.id))
  cards.push((await both('POST', '/accounts', { name: 'Card', type: 'credit', openingPaise: R(1500), creditLimitPaise: R(50000) })).id)
  const money = () => 1 + random(400000)
  const change = {
    async expense() { const t = await both('POST', '/transactions', { type: 'expense', amountPaise: money(), accountId: pick([...accounts, ...cards]), categoryId: pick(expense), date: day(), merchant: pick(['Tea', 'tea', 'Ñandú', 'Bus 12', '']), note: pick(['', 'a_b', '100%']), method: 'upi', ...(random(4) === 0 && { shares: [{ name: 'Asha', amountPaise: 1 }] }) }, random(5) ? {} : { 'Idempotency-Key': `key-${random(12)}` }); if (t) { spent.push(t); all.push(t) } },
    async income() { const t = await both('POST', '/transactions', { type: 'income', amountPaise: money(), accountId: pick(accounts), categoryId: pick(income), date: day() }); if (t) all.push(t) },
    async refund() { const e = pick(spent); if (e) { const t = await both('POST', '/transactions', { type: 'refund', amountPaise: 1 + random(e.amountPaise), accountId: e.accountId, categoryId: e.categoryId, refundOfId: e.id, date: '2037-03-09' }); if (t) all.push(t) } },
    async payback() { const e = spent.find(x => x.shares.length); if (e) await both('POST', '/transactions', { type: 'payback', amountPaise: 1, accountId: accounts[0], shareOfId: e.id, shareId: e.shares[0].id, date: '2037-03-09' }) },
    async move() { const card = random(2); await both('POST', '/transactions', { type: card ? 'repayment' : 'transfer', amountPaise: money(), accountId: accounts[0], toAccountId: card ? cards[0] : accounts[1], date: day() }) },
    async edit() { const e = pick(spent); if (e) { const now = await both('GET', `/transactions/${e.id}`); if (now) await both('PUT', `/transactions/${e.id}`, { type: 'expense', amountPaise: money(), accountId: pick(accounts), categoryId: pick([now.categoryId, pick(expense)]), date: day(), version: now.version - (random(6) === 0), shares: now.shares }) } },
    async remove() { const t = pick(all); if (t) await both('DELETE', `/transactions/${t.id}`) },
    async plan() { const c = await both('POST', '/commitments', { name: 'Plan', kind: pick(['rent', 'emi', 'subscription']), amountPaise: money(), categoryId: pick(expense), accountId: pick(accounts), dayOfMonth: 1 + random(31), firstMonth: pick(['2036-12', '2037-02', '2037-03']), intervalMonths: pick([1, 3]) }); if (c) plans.push(c) },
    async stop() { const c = pick(plans); if (c) await both(...(random(2) ? ['POST', `/commitments/${c.id}/stop`] : ['DELETE', `/commitments/${c.id}`])) },
    async pay() { const o = pick((await both('GET', '/bills')).occurrences); if (o) { if (random(4)) await both('POST', `/occurrences/${o.id}/payments`, { amountPaise: 1 + random(o.amountPaise), accountId: accounts[0], date: TODAY }); else await both('PATCH', `/occurrences/${o.id}`, { skipped: true }) } await both('GET', `/occurrences/${o?.id ?? 'x'}/candidates`) },
    async goal() { const g = await both('POST', '/goals', { name: 'Trip', targetPaise: money() }); if (g) goals.push(g.id) },
    async save() { const g = pick(goals); if (g) await both('POST', `/goals/${g}/entries`, { kind: pick(['contribution', 'contribution', 'withdrawal']), amountPaise: 1 + random(90000), accountId: pick(accounts), date: day() }) },
    async budget() { await both('PUT', '/budgets', { month: pick(['2037-02', '2037-03']), categoryId: pick(expense), limitPaise: money() }); if (!random(3)) await both('POST', '/budgets/copy', { month: '2037-03' }) },
    async statement() { await both('POST', `/accounts/${cards[0]}/statements`, { statementDate: day(), dueDate: '2037-03-25', balancePaise: money(), minimumDuePaise: 1 }) }
  }
  const views = ['/overview', '/overview?month=2037-02', '/calendar?month=2037-02', '/reports?months=6', '/summary', '/accounts', '/transactions?limit=100', '/transactions?q=TEA&types=expense&from=2037-02-01', '/transactions?q=a_b', '/transactions/defaults', '/owed', '/budgets', '/bills', '/goals', '/categories']
  for (let i = 0; i < 260; i++) {
    await change[pick(Object.keys(change))]()
    if (i % 26 === 25) for (const path of [...views, `/accounts/${cards[0]}`]) await both('GET', path)
  }
  t.diagnostic(`${compared} answers compared, ${all.length} payments`)
  assert.ok(compared > 400 && all.length > 40)
})
