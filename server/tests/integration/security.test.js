import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import mongoose from 'mongoose'
import { client, newUser, R, startApi, TODAY } from './harness.js'

let api
before(async () => { api = await startApi() })
after(() => api?.stop())

test('one owner can never read, change or reference another owner’s records', async () => {
  const [a, b] = await Promise.all([newUser(api.origin), newUser(api.origin)])
  const mine = await a.account('Mine', 'savings', R(5000))
  const card = await a.account('Card', 'credit', 0, R(5000))
  const theirs = await b.account('Theirs', 'savings', R(5000))
  const row = await a.post({ type: 'expense', amountPaise: R(10), accountId: mine.id, categoryId: a.cat('Dining'), merchant: 'Secret cafe' })
  const goal = await a.ok('POST', '/goals', { name: 'G', targetPaise: R(10) })
  const fields = { type: 'expense', amountPaise: R(10), accountId: theirs.id, categoryId: b.cat('Dining'), date: TODAY }
  const commitment = { name: 'X', kind: 'other', amountPaise: R(1), categoryId: a.cat('Other'), accountId: mine.id, dayOfMonth: 20, firstMonth: '2037-03' }
  const c = await a.ok('POST', '/commitments', commitment)
  const occ = (await a.ok('GET', '/bills')).occurrences[0]
  const budget = await a.ok('PUT', '/budgets', { month: '2037-03', categoryId: a.cat('Dining'), limitPaise: R(1) })
  const statement = await a.ok('POST', `/accounts/${card.id}/statements`, { statementDate: TODAY, dueDate: TODAY, balancePaise: 0, minimumDuePaise: 0 })
  const missing = [
    ['GET', `/transactions/${row.id}`], ['PUT', `/transactions/${row.id}`, { ...fields, version: 1 }], ['DELETE', `/transactions/${row.id}`],
    ['GET', `/accounts/${mine.id}`], ['PUT', `/accounts/${mine.id}`, { name: 'x', type: 'savings', openingPaise: 0 }], ['DELETE', `/accounts/${mine.id}`],
    ['DELETE', `/accounts/${card.id}/statements/${statement.id}`], ['PATCH', `/categories/${a.cat('Dining')}`, { name: 'x' }], ['DELETE', `/categories/${a.cat('Dining')}`],
    ['DELETE', `/budgets/${budget.id}`], ['PUT', `/commitments/${c.id}`, { ...commitment, categoryId: b.cat('Other'), accountId: theirs.id }],
    ['POST', `/commitments/${c.id}/stop`], ['DELETE', `/commitments/${c.id}`], ['PATCH', `/occurrences/${occ.id}`, { skipped: true }],
    ['GET', `/occurrences/${occ.id}/candidates`], ['POST', `/occurrences/${occ.id}/payments`, { amountPaise: 1, accountId: theirs.id, date: TODAY }],
    ['PUT', `/goals/${goal.id}`, { name: 'x', targetPaise: 1 }], ['DELETE', `/goals/${goal.id}`],
    ['POST', `/goals/${goal.id}/entries`, { kind: 'contribution', amountPaise: 1, accountId: theirs.id, date: TODAY }]
  ]
  for (const args of missing) assert.equal((await b.call(...args)).status, 404, args.slice(0, 2).join(' '))
  const refused = [
    ['POST', '/transactions', { ...fields, accountId: mine.id }], ['POST', '/transactions', { ...fields, categoryId: a.cat('Dining') }],
    ['POST', '/transactions', { ...fields, type: 'transfer', categoryId: null, toAccountId: mine.id }], ['POST', '/transactions', { ...fields, type: 'refund', refundOfId: row.id }],
    ['PUT', '/budgets', { month: '2037-03', categoryId: a.cat('Dining'), limitPaise: 1 }], ['POST', '/commitments', commitment]
  ]
  for (const args of refused) assert.equal((await b.call(...args)).status, 422, args.slice(0, 2).join(' '))
  assert.equal((await b.ok('GET', `/transactions?accountId=${mine.id}`)).count, 0)
  assert.doesNotMatch(await b.ok('GET', '/transactions/export.csv'), /Secret/)
  assert.doesNotMatch(await b.ok('GET', '/transactions/export.xlsx'), /Secret/)
  assert.equal((await b.overview()).totals.currentPaise, 0)
  assert.equal((await a.accounts()).Mine.balancePaise, R(4990))
})

test('invalid amounts, dates and unknown fields are refused', async () => {
  const u = await newUser(api.origin)
  const bank = await u.account('Bank', 'savings', R(5000))
  const card = await u.account('Card', 'credit', 0, R(5000))
  const good = { type: 'expense', amountPaise: 100, accountId: bank.id, categoryId: u.cat('Dining'), date: TODAY }
  for (const bad of [{ amountPaise: 0 }, { amountPaise: -5 }, { amountPaise: 1.5 }, { amountPaise: '100' }, { amountPaise: Number.MAX_SAFE_INTEGER + 1 }, { amountPaise: null },
    { date: '2037-02-30' }, { date: '2037-03-11' }, { userId: bank.id }, { accountId: { $ne: null } }, { categoryId: u.cat('Salary') },
    { type: 'income', categoryId: u.cat('Salary'), accountId: card.id }, { type: 'transfer', categoryId: null, toAccountId: bank.id }, { type: 'transfer', categoryId: null, toAccountId: card.id }]) {
    const r = await u.call('POST', '/transactions', { ...good, ...bad })
    assert.equal(r.status, 422, JSON.stringify(bad))
    assert.ok(r.data.error.message)
  }
  assert.equal((await u.ok('GET', '/transactions')).count, 0)
  assert.equal((await u.call('GET', '/transactions?from[$gt]=1')).status, 422)
})

test('filters combine, paginate and match the protected CSV', async () => {
  const u = await newUser(api.origin)
  const bank = await u.account('Bank', 'savings', R(5000))
  const wallet = await u.account('Wallet', 'cash', R(5000))
  const add = (merchant, amount, more = {}) => u.post({ type: 'expense', amountPaise: R(amount), accountId: bank.id, categoryId: u.cat('Dining'), method: 'upi', merchant, ...more })
  await add('=HYPERLINK("x")', 10)
  await add('Tea (stall)', 20, { date: '2037-03-01' })
  await add('Bus', 30, { categoryId: u.cat('Transport'), accountId: wallet.id })
  assert.equal((await u.ok('GET', `/transactions?q=${encodeURIComponent('(stall)')}`)).count, 1)
  assert.equal((await u.ok('GET', '/transactions?q=transport')).count, 1)
  const page = await u.ok('GET', `/transactions?types=expense&categoryId=${u.cat('Dining')}&limit=1&page=2`)
  assert.deepEqual([page.count, page.pages, page.items[0].merchant, page.netSpendingPaise], [2, 2, 'Tea (stall)', R(30)])
  const csv = await u.ok('GET', '/transactions/export.csv?from=2037-03-10&method=upi')
  const lines = csv.trim().split('\r\n')
  assert.equal(lines.length, 3)
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/)
  assert.match(csv, /,Out,10\.00,/)
  const res = await fetch(`${api.origin}/api/v1/transactions/export.xlsx?from=2037-03-10&method=upi`, { headers: { cookie: u.cookie } })
  assert.match(res.headers.get('content-disposition'), /transactions-2037-03-10\.xlsx/)
  const book = Buffer.from(await res.arrayBuffer()).toString()
  assert.match(book, /<t xml:space="preserve">=HYPERLINK\(&quot;x&quot;\)<\/t>/) // text, not a formula
  assert.match(book, /<f>SUBTOTAL\(109,J2:J3\)<\/f><v>40\.00<\/v>/)
  assert.doesNotMatch(book, /Tea \(stall\)/)
})

test('sessions: cookies, CSRF, logout and hashed secrets', async () => {
  const u = await newUser(api.origin)
  const body = { name: 'New', kind: 'expense' }
  assert.equal((await u.call('POST', '/categories', body, { 'X-CSRF-Token': 'wrong' })).status, 403)
  assert.equal((await u.call('POST', '/categories', body, { Origin: 'https://evil.example' })).status, 403)
  assert.equal((await client(api.origin).call('POST', '/auth/login', { email: 'a@b.test', password: 'x' }, { 'X-Requested-With': '' })).status, 403)
  const cookie = u.cookie
  const db = mongoose.connection.db
  assert.equal(await db.collection('sessions').countDocuments({ tokenHash: cookie.split('=')[1] }), 0)
  assert.match((await db.collection('users').findOne()).passwordHash, /^\$argon2id\$/)
  await u.ok('POST', '/auth/logout')
  assert.equal((await u.call('GET', '/overview', undefined, { cookie })).status, 401)
})

test('login works, sets a safe cookie and throttles guesses', async () => {
  const email = 'throttle@example.test'
  const c = client(api.origin)
  await c.ok('POST', '/auth/register', { name: 'T', email, password: 'a-long-test-phrase' })
  assert.equal((await c.call('POST', '/auth/register', { name: 'T', email: email.toUpperCase(), password: 'a-long-test-phrase' })).status, 409)
  const good = await c.call('POST', '/auth/login', { email, password: 'a-long-test-phrase' })
  assert.equal(good.status, 200)
  assert.match(good.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/)
  const statuses = await Promise.all(Array.from({ length: 7 }, () => c.call('POST', '/auth/login', { email, password: 'wrong' })))
  assert.deepEqual(statuses.map(r => r.status).sort(), [401, 401, 401, 401, 401, 429, 429])
})

test('onboarding runs once and never starts with arrears', async () => {
  const u = await newUser(api.origin, { payday: null })
  const input = {
    paydayDay: 1, accounts: [{ name: 'Bank', type: 'savings', openingPaise: R(100) }, { name: 'Card', type: 'credit', openingPaise: R(5), creditLimitPaise: R(50) }],
    commitments: [{ name: 'Rent', kind: 'rent', amountPaise: R(10), dayOfMonth: 5, accountIndex: 0 }]
  }
  const race = await Promise.all([u.call('POST', '/onboarding', input), u.call('POST', '/onboarding', input)])
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409])
  assert.equal(Object.keys(await u.accounts()).length, 2)
  const { position } = await u.overview()
  assert.equal(position.obligations.some(o => o.overdue), false)
  assert.equal(position.availablePaise, R(100))
})

test('records in use are archived rather than deleted', async () => {
  const u = await newUser(api.origin)
  const bank = await u.account('Bank', 'savings', R(100))
  await u.post({ type: 'expense', amountPaise: R(10), accountId: bank.id, categoryId: u.cat('Dining') })
  assert.equal((await u.call('DELETE', `/accounts/${bank.id}`)).status, 409)
  assert.equal((await u.call('DELETE', `/categories/${u.cat('Dining')}`)).status, 409)
  assert.equal((await u.call('PUT', `/accounts/${bank.id}`, { name: 'Bank', type: 'savings', openingPaise: R(100), archived: true })).status, 409)
  await u.ok('DELETE', `/categories/${u.cat('Travel')}`)
})
