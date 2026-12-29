import './aliases.js'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
const { financeSuite, R, TODAY, userHelpers } = await import('../../server/tests/finance-suite.js')
const { openDatabase } = await import('../src/local/database.js')
const { clock } = await import('../src/local/ledger.js')
const { request } = await import('../src/local/router.js')

clock.now = () => new Date(`${TODAY}T06:30:00Z`)
function memoryDriver() {
  let db = new DatabaseSync(':memory:')
  const script = async sql => { db.exec(sql) }
  return {
    all: async (sql, values) => db.prepare(sql).all(...values).map(r => ({ ...r })), run: async (sql, values) => { db.prepare(sql).run(...values) }, script,
    begin: () => script('BEGIN'), commit: () => script('COMMIT'), rollback: () => script('ROLLBACK'), erase: async () => { db.close(); db = new DatabaseSync(':memory:') }
  }
}
async function newUser({ payday = 31 } = {}) {
  const database = await openDatabase(memoryDriver())
  const call = async (method, path, body, headers = {}) => {
    try { return { status: method === 'POST' ? 201 : 200, data: await request(database, method, path, { body, key: headers['Idempotency-Key'] }) } } catch (err) {
      if (!err.status) throw err
      return { status: err.status, data: { error: { message: err.message, fields: err.fields } } }
    }
  }
  const ok = async (...args) => { const r = await call(...args); if (r.status >= 400) throw new Error(`${args[0]} ${args[1]} -> ${r.status} ${JSON.stringify(r.data)}`); return r.data }
  if (payday) await ok('PATCH', '/me', { paydayDay: payday })
  return { ...await userHelpers({ call, ok }), database }
}
financeSuite(newUser)

test('a failed change leaves nothing behind', async () => {
  const u = await newUser()
  await assert.rejects(u.database.transaction(async db => { await db.run(`INSERT INTO accounts (id, name, type, openingPaise, createdAt) VALUES ('x', 'x', 'cash', 5, 'now')`); throw new Error('stop') }))
  assert.deepEqual(await u.accounts(), {})
})
test('filters, paging, search and protected CSV', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(5000))
  const add = (merchant, amount, more = {}) => u.post({ type: 'expense', amountPaise: R(amount), accountId: bank.id, categoryId: u.cat('Dining'), method: 'upi', merchant, ...more })
  await add('=HYPERLINK("x")', 10)
  await add('100% tea_stall', 20, { date: '2037-03-01' })
  await add('Bus', 30, { categoryId: u.cat('Transport') })
  assert.equal((await u.ok('GET', '/transactions?q=0%25%20tea_')).count, 1)
  assert.equal((await u.ok('GET', '/transactions?q=%25')).count, 1)
  assert.equal((await u.ok('GET', '/transactions?q=transport')).count, 1)
  const page = await u.ok('GET', `/transactions?types=expense&categoryId=${u.cat('Dining')}&limit=1&page=2`)
  assert.deepEqual([page.count, page.pages, page.items[0].merchant, page.netSpendingPaise], [2, 2, '100% tea_stall', R(30)])
  const { name, text } = await u.ok('GET', '/transactions/export.csv?from=2037-03-10')
  assert.equal(name, `transactions-${TODAY}.csv`)
  assert.equal(text.trim().split('\r\n').length, 3)
  assert.match(text, /"'=HYPERLINK\(""x""\)"/)
})
test('onboarding, settings, records in use and erase', async () => {
  const u = await newUser({ payday: null })
  assert.equal((await u.ok('GET', '/auth/session')).user.onboarded, false)
  const input = { paydayDay: 1, accounts: [{ name: 'Bank', type: 'savings', openingPaise: R(100) }], commitments: [{ name: 'Rent', kind: 'rent', amountPaise: R(10), dayOfMonth: 5, accountIndex: 0 }] }
  assert.equal((await u.ok('POST', '/onboarding', input)).onboarded, true)
  assert.equal((await u.call('POST', '/onboarding', input)).status, 409)
  assert.equal((await u.overview()).position.obligations.some(o => o.overdue), false)
  const { Bank } = await u.accounts()
  await u.post({ type: 'expense', amountPaise: 100, accountId: Bank.id, categoryId: u.cat('Dining') })
  for (const path of [`/accounts/${Bank.id}`, `/categories/${u.cat('Dining')}`]) assert.equal((await u.call('DELETE', path)).status, 409)
  assert.equal((await u.call('POST', '/categories', { name: 'DINING', kind: 'expense' })).status, 409)
  assert.equal((await u.call('POST', '/transactions', { type: 'expense', amountPaise: 1.5, date: TODAY, accountId: Bank.id, categoryId: u.cat('Dining') })).status, 422)
  await u.database.erase()
  assert.equal((await u.ok('GET', '/auth/session')).user.onboarded, false)
  assert.deepEqual(await u.accounts(), {})
})
