import './aliases.js'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
const { openDatabase } = await import('../src/local/database.js')
const { createBackup, readBackup, restoreBackup } = await import('../src/local/backup.js')
const { request } = await import('../src/local/router.js')

const newPhone = () => {
  let db = new DatabaseSync(':memory:')
  const script = async sql => { db.exec(sql) }
  return openDatabase({ all: async (sql, v) => db.prepare(sql).all(...v).map(r => ({ ...r })), run: async (sql, v) => { db.prepare(sql).run(...v) }, script, begin: () => script('BEGIN'), commit: () => script('COMMIT'), rollback: () => script('ROLLBACK') })
}
const PHOTO = `data:image/jpeg;base64,${'/9j/4AAQ'.repeat(5000)}`
const backup = async phone => (await phone.transaction(createBackup)).text
const restore = (phone, text) => phone.transaction(async db => restoreBackup(db, readBackup(text)))
const records = async phone => JSON.parse(await backup(phone)).data
// One of everything that points at something else, and enough rows to need several statements.
async function used() {
  const phone = await newPhone()
  const go = (method, path, body) => request(phone, method, path, { body })
  const date = (await go('GET', '/overview')).position.today ?? new Date().toISOString().slice(0, 10)
  await go('PATCH', '/me', { name: 'Priya', paydayDay: 1, hideAmounts: true })
  const bank = await go('POST', '/accounts', { name: 'Bank', type: 'savings', openingPaise: 5_000_000, upiId: 'priya@okbank', otherUpiIds: ['priya.home@okaxis'] })
  const card = await go('POST', '/accounts', { name: 'Card', type: 'credit', openingPaise: 0, creditLimitPaise: 9_000_000 })
  const dining = (await go('GET', '/categories')).find(c => c.name === 'Dining')
  const spend = (merchant, more = {}) => go('POST', '/transactions', { type: 'expense', amountPaise: 12_000, date, accountId: bank.id, categoryId: dining.id, method: 'upi', merchant, ...more })
  const first = await spend('Café “Ümlaut” ☕ \n=1+1')
  for (let i = 0; i < 120; i++) await spend(`Shop ${i}`)
  await go('POST', '/transactions', { type: 'refund', amountPaise: 2000, date, accountId: bank.id, categoryId: dining.id, refundOfId: first.id })
  await go('POST', '/transactions', { type: 'transfer', amountPaise: 3000, date, accountId: bank.id, toAccountId: (await go('POST', '/accounts', { name: 'Cash', type: 'cash', openingPaise: 0 })).id })
  await go('POST', '/commitments', { name: 'Rent', kind: 'rent', amountPaise: 90_000, categoryId: dining.id, accountId: bank.id, dayOfMonth: 5, firstMonth: date.slice(0, 7), intervalMonths: 1, instalments: null, note: '' })
  await go('PUT', '/budgets', { month: date.slice(0, 7), categoryId: dining.id, limitPaise: 500_000 })
  const goal = await go('POST', '/goals', { name: 'Trip', targetPaise: 800_000, targetDate: null, note: '' })
  await go('POST', `/goals/${goal.id}/entries`, { kind: 'contribution', amountPaise: 1000, accountId: bank.id, date, note: '' })
  await go('PUT', `/transactions/${first.id}/receipt`, { image: PHOTO })
  return { phone, go, card, first }
}

test('a backup brings back every record on a new phone, which then works as before', async () => {
  const { phone, go } = await used()
  const next = await newPhone()
  await restore(next, await backup(phone))
  assert.deepEqual(await records(next), await records(phone))
  for (const path of ['/accounts', '/overview', '/bills', '/goals', '/transactions', '/auth/session']) assert.deepEqual(await request(next, 'GET', path), await go('GET', path), path)
  assert.equal((await request(next, 'GET', '/transactions')).count, 123)
  await request(next, 'POST', '/goals', { body: { name: 'Bike', targetPaise: 100, targetDate: null, note: '' } })
  await assert.rejects(request(next, 'DELETE', `/accounts/${(await go('GET', '/accounts'))[0].id}`), { status: 409 }) // links are still guarded
})
test('restoring replaces what was there', async () => {
  const { phone } = await used()
  const before = await backup(phone)
  await request(phone, 'POST', '/goals', { body: { name: 'Later', targetPaise: 100, targetDate: null, note: '' } })
  await restore(phone, before)
  assert.deepEqual((await request(phone, 'GET', '/goals')).goals?.map(g => g.name) ?? (await request(phone, 'GET', '/goals')).map(g => g.name), ['Trip'])
})
test('a wrong, newer or damaged file changes nothing', async () => {
  const { phone } = await used()
  const text = await backup(phone)
  const before = await records(phone)
  const change = edit => { const b = JSON.parse(text); edit(b); return JSON.stringify(b) }
  const files = {
    'not JSON': ['hello', /not an MG Wallet backup/], 'other JSON': ['{"a":1}', /not an MG Wallet backup/], 'null': ['null', /not an MG Wallet backup/],
    'cut short': [text.slice(0, -500), /damaged/], 'newer app': [change(b => { b.schema = 99 }), /newer version/], 'newer format': [change(b => { b.format = 2 }), /newer version/],
    'missing table': [change(b => { delete b.data.goals }), /damaged/], 'missing row': [change(b => { b.data.transactions.pop() }), /damaged/],
    'broken link': [change(b => { b.data.accounts.pop(); b.counts.accounts-- }), /damaged/],
    'text as an amount': [change(b => { b.data.transactions[5].amountPaise = '12; DROP TABLE goals' }), /damaged/], 'half a paisa': [change(b => { b.data.transactions[5].amountPaise = 1.5 }), /damaged/],
    'negative amount': [change(b => { b.data.transactions[5].amountPaise = -5 }), /damaged/], 'same id twice': [change(b => { b.data.goals.push(b.data.goals[0]); b.counts.goals++ }), /damaged/],
    'unknown column': [change(b => { for (const g of b.data.goals) g['x) VALUES (1); --'] = 1 }), /damaged/], 'missing column': [change(b => { for (const t of b.data.transactions) delete t.shares }), /damaged/],
    'script as a photo': [change(b => { b.data.receipts[0].image = 'data:image/svg+xml;base64,AAAA' }), /damaged/], 'photo without its expense': [change(b => { b.data.receipts[0].transactionId = 'f'.repeat(24) }), /damaged/],
    'broken split': [change(b => { b.data.transactions[0].shares = 'x' }), /damaged/], 'broken UPI IDs': [change(b => { b.data.accounts[0].otherUpiIds = '{' }), /damaged/], 'empty name': [change(b => { b.data.accounts[0].name = null }), /damaged/], 'row is null': [change(b => { b.data.goals[0] = null }), /damaged/]
  }
  for (const [name, [file, message]] of Object.entries(files)) {
    await assert.rejects(restore(phone, file), err => err.status === 422 && message.test(err.message), name)
    assert.deepEqual(await records(phone), before, name)
  }
})
test('a backup from version 1.10, before photos, can still be restored', async () => {
  const { phone } = await used()
  const old = JSON.parse(await backup(phone))
  old.schema = 3
  delete old.data.receipts
  delete old.counts.receipts
  const next = await newPhone()
  await restore(next, JSON.stringify(old))
  assert.deepEqual(await records(next), { ...await records(phone), receipts: [] })
})
test('a backup from version 1.17, before goal pictures, can still be restored', async () => {
  const { phone } = await used()
  const old = JSON.parse(await backup(phone))
  old.schema = 4
  for (const g of old.data.goals) { delete g.picture; delete g.colour }
  delete old.data.profile[0].largeAmounts
  const next = await newPhone()
  await restore(next, JSON.stringify(old))
  assert.ok(old.data.goals.length > 0)
  assert.deepEqual(await records(next), await records(phone))
})
test('a backup from version 1.19, before several UPI IDs, can still be restored', async () => {
  const { phone } = await used()
  const old = JSON.parse(await backup(phone))
  old.schema = 5
  for (const a of old.data.accounts) delete a.otherUpiIds
  for (const t of old.data.transactions) delete t.upiId
  const next = await newPhone()
  await restore(next, JSON.stringify(old))
  const { accounts, ...rest } = await records(phone)
  const back = await records(next)
  assert.deepEqual(back, { ...rest, accounts: accounts.map(a => ({ ...a, otherUpiIds: '[]' })) })
  assert.equal(back.accounts[0].upiId, 'priya@okbank')
})
test('a receipt is kept with its transaction and goes when that goes', async () => {
  const { phone, go, first } = await used()
  const path = `/transactions/${first.id}/receipt`
  assert.equal((await go('GET', path)).image, PHOTO)
  assert.deepEqual((await go('GET', '/transactions?q=Caf')).items.map(t => t.hasReceipt), [true])
  assert.equal((await go('GET', '/transactions')).items[0].hasReceipt, false)
  for (const image of ['data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', `data:image/jpeg;base64,${'A'.repeat(1_000_001)}`]) await assert.rejects(go('PUT', path, { image }), { status: 422 })
  await assert.rejects(go('PUT', `/transactions/${'f'.repeat(24)}/receipt`, { image: PHOTO }), { status: 404 })
  await go('DELETE', path)
  assert.equal(await go('GET', path), null)
  const lone = await go('POST', '/transactions', { type: 'expense', amountPaise: 100, date: first.localDate, accountId: first.accountId, categoryId: first.categoryId })
  await go('PUT', `/transactions/${lone.id}/receipt`, { image: PHOTO })
  await go('DELETE', `/transactions/${lone.id}`)
  assert.equal((await phone.transaction(db => db.raw('SELECT * FROM receipts'))).length, 0)
})
