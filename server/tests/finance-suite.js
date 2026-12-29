import assert from 'node:assert/strict'
import { test } from 'node:test'

export const R = rupees => rupees * 100
export const TODAY = '2037-03-10'

// The same rules run against MongoDB on the server and SQLite in the iOS app.
export function financeSuite(newUser) {
async function scenario() {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(50000))
  const second = await u.account('Second', 'savings', 0)
  const card = await u.account('Card', 'credit', R(3000), R(100000))
  const goal = await u.ok('POST', '/goals', { name: 'Emergency', targetPaise: R(60000), targetDate: '2037-09-01' })
  await u.ok('POST', `/goals/${goal.id}/entries`, { kind: 'contribution', amountPaise: R(5000), accountId: bank.id, date: TODAY })
  await u.ok('POST', `/accounts/${card.id}/statements`, { statementDate: '2037-03-05', dueDate: '2037-03-25', balancePaise: R(3000), minimumDuePaise: R(150) })
  const rent = await u.ok('POST', '/commitments', { name: 'Rent', kind: 'rent', amountPaise: R(12000), categoryId: u.cat('Rent & home'), accountId: bank.id, dayOfMonth: 12, firstMonth: '2037-03' })
  const occurrence = async (period = '2037-03', id = rent.id) => (await u.ok('GET', '/bills')).occurrences.find(o => o.commitmentId === id && o.period === period)
  return { u, bank, second, card, goal, rent, occurrence }
}
const available = async u => (await u.overview()).position.availablePaise

test('worked example: 30,000 available, unchanged by paying rent', async () => {
  const { u, bank, occurrence } = await scenario()
  const { position } = await u.overview()
  assert.deepEqual([position.liquidPaise, position.reservedPaise, position.commitmentsPaise, position.statementsPaise, position.availablePaise], [R(50000), R(5000), R(12000), R(3000), R(30000)])
  const due = await occurrence()
  await u.ok('POST', `/occurrences/${due.id}/payments`, { amountPaise: R(12000), accountId: bank.id, date: TODAY })
  assert.equal(await available(u), R(30000))
  assert.equal((await occurrence()).status, 'paid')
  assert.equal((await u.accounts()).Bank.balancePaise, R(38000))
})

test('paying the card statement in part keeps it unchanged and adds no spending', async () => {
  const { u, bank, card } = await scenario()
  await u.post({ type: 'repayment', amountPaise: R(1000), accountId: bank.id, toAccountId: card.id })
  const o = await u.overview()
  assert.equal(o.position.availablePaise, R(30000))
  assert.equal(o.position.statementsPaise, R(2000))
  assert.equal(o.totals.currentPaise, 0)
  const detail = await u.ok('GET', `/accounts/${card.id}`)
  assert.equal(detail.outstandingPaise, R(2000))
  assert.equal(detail.payments.length, 1)
})

test('own transfer, card purchase, repayment and linked refund', async () => {
  const { u, bank, second, card } = await scenario()
  await u.post({ type: 'transfer', amountPaise: R(2000), accountId: bank.id, toAccountId: second.id })
  let o = await u.overview()
  assert.deepEqual([o.position.liquidPaise, o.totals.currentPaise], [R(50000), 0])
  const buy = await u.post({ type: 'expense', amountPaise: R(600), accountId: card.id, categoryId: u.cat('Dining') })
  assert.equal((await u.accounts()).Card.outstandingPaise, R(3600))
  await u.post({ type: 'repayment', amountPaise: R(600), accountId: bank.id, toAccountId: card.id })
  o = await u.overview()
  assert.deepEqual([o.position.liquidPaise, o.totals.currentPaise], [R(49400), R(600)])
  assert.equal((await u.accounts()).Card.outstandingPaise, R(3000))
  const refund = { type: 'refund', amountPaise: R(100), accountId: card.id, categoryId: u.cat('Dining'), refundOfId: buy.id }
  await u.post(refund)
  assert.equal((await u.overview()).totals.currentPaise, R(500))
  assert.equal((await u.call('POST', '/transactions', { ...refund, date: TODAY, amountPaise: R(501) })).status, 422)
  assert.equal((await u.call('DELETE', `/transactions/${buy.id}`)).status, 409)
})

test('a subscription charged to a card is not counted beside its statement', async () => {
  const { u, card } = await scenario()
  await u.ok('POST', '/commitments', { name: 'Music', kind: 'subscription', amountPaise: R(119), categoryId: u.cat('Entertainment'), accountId: card.id, dayOfMonth: 15, firstMonth: '2037-03' })
  const { position } = await u.overview()
  assert.equal(position.availablePaise, R(30000))
  assert.equal(position.viaCardPaise, R(119))
})

test('missing payday shows cash only', async () => {
  const u = await newUser({ payday: null })
  await u.account('Bank', 'savings', R(100))
  const { position } = await u.overview()
  assert.deepEqual([position.status, position.availablePaise, position.liquidPaise], ['needs_payday', null, R(100)])
})

test('partial payments, arrears, adjusting, skipping and unlinking', async () => {
  const { u, bank } = await scenario()
  const emi = await u.ok('POST', '/commitments', { name: 'Phone EMI', kind: 'emi', amountPaise: R(1000), categoryId: u.cat('EMI & loans'), accountId: bank.id, dayOfMonth: 5, firstMonth: '2037-01', instalments: 6 })
  const find = async period => (await u.ok('GET', '/bills')).occurrences.find(o => o.commitmentId === emi.id && o.period === period)
  const jan = await find('2037-01')
  assert.equal(jan.status, 'overdue')
  assert.equal(await available(u), R(27000))
  const pay = amountPaise => u.call('POST', `/occurrences/${jan.id}/payments`, { amountPaise, accountId: bank.id, date: TODAY })
  const first = await pay(R(400))
  assert.equal((await find('2037-01')).remainingPaise, R(600))
  assert.equal((await pay(R(601))).status, 422)
  await pay(R(600))
  assert.equal((await pay(1)).status, 409)
  const { progress } = (await u.ok('GET', '/bills')).commitments.find(c => c.id === emi.id)
  assert.deepEqual(progress, { total: 6, paid: 1, remaining: 5, remainingPaise: R(5000) })
  assert.equal((await u.call('PATCH', `/occurrences/${jan.id}`, { skipped: true })).status, 409)
  await u.ok('DELETE', `/occurrences/${jan.id}/payments/${first.data.id}`)
  assert.equal((await find('2037-01')).remainingPaise, R(400))
  await u.ok('POST', `/occurrences/${jan.id}/payments`, { transactionId: first.data.id })
  assert.equal((await find('2037-01')).status, 'paid')
  const feb = await find('2037-02')
  await u.ok('PATCH', `/occurrences/${feb.id}`, { skipped: true })
  assert.equal(await available(u), R(28000)) // January is paid from cash and March is still overdue
})

test('duplicate and concurrent bill payments post once', async () => {
  const { u, bank, occurrence } = await scenario()
  const due = await occurrence()
  const pay = key => u.call('POST', `/occurrences/${due.id}/payments`, { amountPaise: R(12000), accountId: bank.id, date: TODAY }, { 'Idempotency-Key': key })
  const race = await Promise.all(['race-key-1', 'race-key-2', 'race-key-3', 'race-key-4'].map(pay))
  assert.equal(race.filter(r => r.status === 201).length, 1)
  assert.equal(race.filter(r => r.status === 409).length, 3)
  const winner = race.findIndex(r => r.status === 201)
  const retry = await pay(`race-key-${winner + 1}`)
  assert.equal(retry.data.id, race[winner].data.id)
  assert.equal((await u.accounts()).Bank.balancePaise, R(38000))
})

test('one idempotency key makes one transaction, even in parallel', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(1000))
  const fields = { type: 'expense', amountPaise: R(120), accountId: bank.id, categoryId: u.cat('Dining'), date: TODAY }
  const rows = await Promise.all(Array.from({ length: 5 }, () => u.post(fields, 'same-key-123')))
  assert.equal(new Set(rows.map(r => r.id)).size, 1)
  assert.equal((await u.accounts()).Bank.balancePaise, R(880))
  assert.equal((await u.call('POST', '/transactions', { ...fields, amountPaise: R(1) }, { 'Idempotency-Key': 'same-key-123' })).status, 409)
})

test('edits and deletes keep balances right and stale edits are refused', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(1000))
  const cash = await u.account('Wallet', 'cash', R(100))
  const row = await u.post({ type: 'expense', amountPaise: R(200), accountId: bank.id, categoryId: u.cat('Dining') })
  const edit = { type: 'expense', amountPaise: R(50), accountId: cash.id, categoryId: u.cat('Transport'), date: '2037-02-28', version: 1 }
  const race = await Promise.all([u.call('PUT', `/transactions/${row.id}`, edit), u.call('PUT', `/transactions/${row.id}`, edit)])
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409])
  let a = await u.accounts()
  assert.deepEqual([a.Bank.balancePaise, a.Wallet.balancePaise], [R(1000), R(50)])
  assert.equal((await u.overview()).totals.currentPaise, 0)
  assert.equal((await u.overview('2037-02')).totals.currentPaise, R(50))
  await u.ok('DELETE', `/transactions/${row.id}`)
  a = await u.accounts()
  assert.equal(a.Wallet.balancePaise, R(100))
})

test('recurring dates clamp, repeat reads do not duplicate, edits keep paid history', async () => {
  const { u, bank, rent, occurrence } = await scenario()
  const c = await u.ok('POST', '/commitments', { name: 'Month end', kind: 'other', amountPaise: R(10), categoryId: u.cat('Other'), accountId: bank.id, dayOfMonth: 31, firstMonth: '2037-01' })
  await Promise.all([u.ok('GET', '/bills'), u.ok('GET', '/bills'), u.overview()])
  const dates = (await u.ok('GET', '/bills')).occurrences.filter(o => o.commitmentId === c.id).map(o => o.dueDate)
  assert.deepEqual(dates, ['2037-01-31', '2037-02-28', '2037-03-31', '2037-04-30'])
  const march = await occurrence()
  await u.ok('POST', `/occurrences/${march.id}/payments`, { amountPaise: R(12000), accountId: bank.id, date: TODAY })
  await u.ok('PUT', `/commitments/${rent.id}`, { name: 'Rent', kind: 'rent', amountPaise: R(13000), categoryId: u.cat('Rent & home'), accountId: bank.id, dayOfMonth: 1, firstMonth: '2037-03' })
  assert.equal((await occurrence()).amountPaise, R(12000))
  const april = await occurrence('2037-04')
  assert.deepEqual([april.dueDate, april.amountPaise], ['2037-04-01', R(13000)])
  assert.equal((await u.call('DELETE', `/commitments/${rent.id}`)).status, 409)
  await u.ok('POST', `/commitments/${rent.id}/stop`)
  assert.equal(await occurrence('2037-04'), undefined)
  assert.equal((await occurrence()).status, 'paid')
})

test('goals reserve money already held and never add to it', async () => {
  const { u, bank, goal } = await scenario()
  const entry = (kind, amountPaise) => u.call('POST', `/goals/${goal.id}/entries`, { kind, amountPaise, accountId: bank.id, date: TODAY })
  assert.equal((await entry('contribution', R(45001))).status, 422)
  assert.equal((await entry('withdrawal', R(5001))).status, 422)
  const race = await Promise.all([entry('contribution', R(30000)), entry('contribution', R(30000))])
  assert.deepEqual(race.map(r => r.status).sort(), [201, 422])
  assert.equal((await u.accounts()).Bank.balancePaise, R(50000))
  assert.equal((await u.overview()).position.liquidPaise, R(50000))
  const [g] = await u.ok('GET', '/goals')
  assert.deepEqual([g.savedPaise, g.plan.monthsLeft, g.plan.monthlyPaise], [R(35000), 6, Math.ceil(R(25000) / 6)])
})

test('budget alerts at 80% and 100%, net of refunds', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(5000))
  await u.ok('PUT', '/budgets', { month: '2037-03', categoryId: u.cat('Dining'), limitPaise: R(1000) })
  const status = async () => (await u.ok('GET', '/budgets?month=2037-03')).items[0]
  const spend = amountPaise => u.post({ type: 'expense', amountPaise, accountId: bank.id, categoryId: u.cat('Dining') })
  await spend(R(799)); assert.equal((await status()).status, 'ok')
  await spend(R(1)); assert.equal((await status()).status, 'near')
  await spend(R(200)); assert.equal((await status()).status, 'reached')
  await spend(R(50)); assert.deepEqual([(await status()).status, (await status()).overPaise], ['over', R(50)])
  await u.post({ type: 'refund', amountPaise: R(300), accountId: bank.id, categoryId: u.cat('Dining') })
  assert.equal((await status()).status, 'ok')
  await u.ok('POST', '/budgets/copy', { month: '2037-04' })
  assert.equal((await u.ok('GET', '/budgets?month=2037-04')).items[0].limitPaise, R(1000))
})

test('reports separate cash flow from spending', async () => {
  const { u, bank, card } = await scenario()
  await u.post({ type: 'income', amountPaise: R(9000), accountId: bank.id, categoryId: u.cat('Salary') })
  await u.post({ type: 'expense', amountPaise: R(600), accountId: card.id, categoryId: u.cat('Dining') })
  await u.post({ type: 'repayment', amountPaise: R(200), accountId: bank.id, toAccountId: card.id })
  const report = await u.ok('GET', '/reports?months=3')
  assert.deepEqual(report.trend.at(-1), { month: '2037-03', incomePaise: R(9000), netSpendingPaise: R(600), cashFlowPaise: R(8800) })
  assert.match(report.insights[0].text, /nothing to compare/)
})
}

// Shortcuts over { call, ok }, whichever backend answers.
export async function userHelpers(api) {
  const categories = await api.ok('GET', '/categories')
  const cat = name => categories.find(c => c.name === name).id
  const account = (name, type, opening, creditLimitPaise = null) => api.ok('POST', '/accounts', { name, type, openingPaise: opening, creditLimitPaise })
  const post = (fields, key) => api.ok('POST', '/transactions', { date: TODAY, ...fields }, key ? { 'Idempotency-Key': key } : {})
  const overview = month => api.ok('GET', `/overview${month ? `?month=${month}` : ''}`)
  const accounts = async () => Object.fromEntries((await api.ok('GET', '/accounts')).map(a => [a.name, a]))
  return { ...api, get cookie() { return api.cookie }, cat, account, post, overview, accounts }
}
