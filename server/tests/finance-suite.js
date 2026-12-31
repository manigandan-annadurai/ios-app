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

test('paying a planned bill leaves the daily amount alone, buying something does not', async () => {
  const { u, bank, card, occurrence } = await scenario()
  const daily = async () => (await u.overview()).position.daily
  const start = await daily()
  assert.deepEqual([start.startPaise, start.spentPaise, start.dayPaise], [R(30000), 0, Math.floor(30000 / start.daysLeft) * 100])
  await u.ok('POST', `/occurrences/${(await occurrence()).id}/payments`, { amountPaise: R(12000), accountId: bank.id, date: TODAY })
  assert.deepEqual(await daily(), start)
  const lunch = await u.post({ type: 'expense', amountPaise: R(120), accountId: bank.id, categoryId: u.cat('Dining') })
  await u.post({ type: 'expense', amountPaise: R(80), accountId: card.id, categoryId: u.cat('Dining') })
  await u.post({ type: 'expense', amountPaise: R(50), accountId: bank.id, categoryId: u.cat('Dining'), date: '2037-03-09' })
  let d = await daily()
  assert.deepEqual([d.startPaise, d.spentPaise, d.leftPaise], [R(29950), R(200), d.dayPaise - R(200)])
  await u.post({ type: 'refund', amountPaise: R(20), accountId: bank.id, categoryId: u.cat('Dining'), refundOfId: lunch.id })
  d = await daily()
  assert.deepEqual([d.startPaise, d.spentPaise], [R(29950), R(180)])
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
  assert.deepEqual([position.status, position.availablePaise, position.liquidPaise, position.daily], ['needs_payday', null, R(100), null])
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

test('the calendar adds up each day as Overview does', async () => {
  const { u, bank, second, card } = await scenario()
  const add = (type, amount, date, more) => u.ok('POST', '/transactions', { type, amountPaise: R(amount), date, accountId: bank.id, categoryId: u.cat('Dining'), ...more })
  const meal = await add('expense', 900, '2037-03-02', { shares: [{ name: 'Asha', amountPaise: R(300) }] })
  await add('expense', 200, '2037-03-02', { accountId: card.id })
  await add('expense', 500, '2037-03-04')
  await add('refund', 100, '2037-03-04')
  await add('refund', 50, '2037-03-05')
  await add('income', 7000, '2037-03-04', { categoryId: u.cat('Salary') })
  await add('transfer', 1000, '2037-03-06', { categoryId: null, toAccountId: second.id })
  await add('payback', 300, '2037-03-07', { categoryId: null, shareOfId: meal.id, shareId: meal.shares[0].id })
  await add('expense', 77, '2037-02-28')
  const month = await u.ok('GET', '/calendar?month=2037-03')
  assert.deepEqual(month.days, [
    { date: '2037-03-02', spentPaise: R(800), inPaise: 0 }, { date: '2037-03-04', spentPaise: R(400), inPaise: R(7000) },
    { date: '2037-03-05', spentPaise: -R(50), inPaise: 0 }, { date: '2037-03-07', spentPaise: 0, inPaise: R(300) }
  ])
  assert.equal(month.spentPaise, R(1150))
  assert.equal(month.spentPaise, (await u.ok('GET', '/reports?month=2037-03')).totals.currentPaise)
  assert.equal((await u.ok('GET', '/calendar')).month, '2037-03')
  assert.equal((await u.call('GET', '/calendar?month=2037-04')).status, 422)
  assert.deepEqual((await u.ok('GET', '/calendar?month=2037-01')).days, [])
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

  // The picture and colour stay until they are changed, and larger amounts stays off until it is chosen.
  const plain = await u.ok('POST', '/goals', { name: 'Old style', targetPaise: R(100) })
  assert.deepEqual([plain.picture, plain.colour], ['target', null])
  const trip = await u.ok('POST', '/goals', { name: 'Trip', targetPaise: R(100), picture: 'plane', colour: 3 })
  assert.deepEqual([trip.picture, trip.colour], ['plane', 3])
  const renamed = await u.ok('PUT', `/goals/${trip.id}`, { name: 'Goa trip', targetPaise: R(200) })
  assert.deepEqual([renamed.name, renamed.picture, renamed.colour], ['Goa trip', 'plane', 3])
  for (const wrong of [{ picture: 'rocket' }, { colour: 0 }, { colour: 6 }]) assert.equal((await u.call('POST', '/goals', { name: 'Bad', targetPaise: R(100), ...wrong })).status, 422)
  assert.equal((await u.ok('PATCH', '/me', { theme: 'dark' })).largeAmounts, false)
  assert.equal((await u.ok('PATCH', '/me', { largeAmounts: true })).largeAmounts, true)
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

test('a split payment counts only your share and tracks what friends owe', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(5000))
  const card = await u.account('Card', 'credit', 0, R(100000))
  await u.ok('PUT', '/budgets', { month: '2037-03', categoryId: u.cat('Dining'), limitPaise: R(1000) })
  const split = { type: 'expense', amountPaise: R(1200), accountId: bank.id, categoryId: u.cat('Dining'), merchant: 'Saravana Bhavan', shares: [{ name: 'Asha', amountPaise: R(500) }, { name: 'Ravi', amountPaise: R(300) }] }
  const dinner = await u.post(split)
  assert.equal((await u.accounts()).Bank.balancePaise, R(3800))
  let o = await u.overview()
  assert.deepEqual([o.totals.currentPaise, o.monthTotals.netSpendingPaise, o.monthTotals.cashFlowPaise, o.owedPaise], [R(400), R(400), R(-1200), R(800)])
  assert.equal((await u.ok('GET', '/budgets?month=2037-03')).items[0].spentPaise, R(400))
  assert.equal((await u.ok('GET', '/transactions?types=expense')).netSpendingPaise, R(400))

  const asha = dinner.shares.find(s => s.name === 'Asha')
  const payback = { type: 'payback', amountPaise: R(200), accountId: bank.id, shareOfId: dinner.id, shareId: asha.id, method: 'upi' }
  const first = await u.post(payback, 'payback-key-1')
  assert.equal((await u.post(payback, 'payback-key-1')).id, first.id)
  assert.equal(first.merchant, 'Asha')
  const bad = async (more, status = 422) => assert.equal((await u.call('POST', '/transactions', { ...payback, date: TODAY, ...more })).status, status)
  await bad({ amountPaise: R(301) })
  await bad({ accountId: card.id })
  await bad({ date: '2037-03-09' })
  await bad({ shareId: bank.id })
  await bad({ categoryId: u.cat('Dining') })
  o = await u.overview()
  assert.deepEqual([o.position.liquidPaise, o.totals.currentPaise, o.monthTotals.incomePaise, o.owedPaise], [R(4000), R(400), 0, R(600)])
  const owed = await u.ok('GET', '/owed')
  assert.deepEqual(owed.people.map(p => [p.name, p.remainingPaise]), [['Asha', R(300)], ['Ravi', R(300)]])
  assert.deepEqual([owed.people[0].items[0].paidPaise, owed.people[0].items[0].merchant], [R(200), 'Saravana Bhavan'])

  const { id, version } = dinner
  const edit = (shares, more = {}) => u.call('PUT', `/transactions/${id}`, { ...split, date: TODAY, version, shares, ...more })
  const ravi = dinner.shares.find(s => s.name === 'Ravi')
  assert.equal((await edit([{ id: ravi.id, name: 'Ravi', amountPaise: R(300) }])).status, 422)
  assert.equal((await edit([{ id: asha.id, name: 'Asha', amountPaise: R(199) }])).status, 422)
  assert.equal((await edit([], { type: 'income', categoryId: u.cat('Salary') })).status, 422)
  assert.equal((await u.call('DELETE', `/transactions/${id}`)).status, 409)
  assert.equal((await edit([{ id: asha.id, name: 'Asha', amountPaise: R(500) }])).status, 200)
  assert.equal((await u.overview()).totals.currentPaise, R(700))
  const refund = { type: 'refund', accountId: bank.id, categoryId: u.cat('Dining'), refundOfId: id, date: TODAY }
  assert.equal((await u.call('POST', '/transactions', { ...refund, amountPaise: R(701) })).status, 422)
  await u.ok('DELETE', `/transactions/${first.id}`)
  assert.equal((await u.ok('GET', '/owed')).totalPaise, R(500))
  for (const shares of [[{ name: 'A', amountPaise: R(1201) }], [{ name: 'A', amountPaise: 1 }, { name: 'a', amountPaise: 1 }], [{ id: bank.id, name: 'A', amountPaise: 1 }]]) {
    assert.equal((await u.call('POST', '/transactions', { ...split, date: TODAY, shares })).status, 422)
  }
})

test('shops are remembered as they were last recorded', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(5000))
  const cash = await u.account('Cash', 'cash', R(5000))
  await u.post({ type: 'expense', amountPaise: 100, accountId: bank.id, categoryId: u.cat('Groceries'), merchant: 'Swiggy', method: 'upi' })
  await u.post({ type: 'expense', amountPaise: 100, accountId: cash.id, categoryId: u.cat('Dining'), merchant: ' SWIGGY ', method: 'cash' })
  const { shops } = await u.ok('GET', '/transactions/defaults')
  assert.deepEqual(shops, [{ key: 'swiggy', categoryId: u.cat('Dining'), accountId: cash.id, method: 'cash', upiId: null }])
})

test('the weekly summary compares the same days', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(50000))
  const spend = (date, amount, category = 'Dining') => u.post({ type: 'expense', amountPaise: R(amount), accountId: bank.id, categoryId: u.cat(category), date })
  assert.match((await u.overview()).week.current.text, /not spent anything/)
  // TODAY is a Tuesday, so this week is 9 to 10 March.
  await spend(TODAY, 2000); await spend('2037-03-09', 1200, 'Transport')
  await spend('2037-03-03', 2600); await spend('2037-03-04', 900)
  const { current, last, days } = (await u.overview()).week
  const day = (date, spent, previous) => ({ date, spentPaise: spent === null ? null : R(spent), previousPaise: R(previous) })
  assert.deepEqual(days, [day('2037-03-09', 1200, 0), day(TODAY, 2000, 2600), day('2037-03-11', null, 900), day('2037-03-12', null, 0), day('2037-03-13', null, 0), day('2037-03-14', null, 0), day('2037-03-15', null, 0)])
  assert.deepEqual([current.from, current.to, current.spentPaise, current.previousPaise], ['2037-03-09', TODAY, R(3200), R(2600)])
  assert.equal(current.text, 'You spent ₹3,200.00, ₹600.00 more than the same days last week. Dining was the largest part, at ₹2,000.00.'.replaceAll('.00', current.text.includes('.00') ? '.00' : ''))
  assert.deepEqual([last.from, last.to, last.spentPaise, last.hasPrevious], ['2037-03-02', '2037-03-08', R(3500), false])
})
test('a bank keeps its UPI ID until it is changed on purpose', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(100))
  const details = { name: 'Bank', type: 'savings', openingPaise: R(100), creditLimitPaise: null }
  const saved = async () => (await u.accounts()).Bank.upiId
  assert.equal(await saved(), null)
  await u.ok('PUT', `/accounts/${bank.id}`, { ...details, upiId: ' priya@oksbi ' })
  assert.equal(await saved(), 'priya@oksbi')
  await u.ok('PUT', `/accounts/${bank.id}`, details)
  assert.equal(await saved(), 'priya@oksbi')
  for (const upiId of ['priya', 'a@b', 'priya@ok sbi', 'priya@oksbi&am=1']) assert.equal((await u.call('PUT', `/accounts/${bank.id}`, { ...details, upiId })).status, 422)
  assert.equal((await u.call('POST', '/accounts', { ...details, name: 'Wallet', type: 'cash', upiId: 'priya@oksbi' })).status, 422)
  await u.ok('PUT', `/accounts/${bank.id}`, { ...details, upiId: null })
  assert.equal(await saved(), null)

  // Several IDs, the main one first. The one paid with stays on the expense and is remembered for the shop.
  const others = async () => (await u.accounts()).Bank.otherUpiIds
  assert.deepEqual(await others(), [])
  await u.ok('PUT', `/accounts/${bank.id}`, { ...details, upiId: 'priya@oksbi', otherUpiIds: ['priya.home@okaxis'] })
  await u.ok('PUT', `/accounts/${bank.id}`, details)
  assert.deepEqual([await saved(), await others()], ['priya@oksbi', ['priya.home@okaxis']])
  for (const bad of [{ upiId: null, otherUpiIds: ['a.b@okaxis'] }, { upiId: 'priya@oksbi', otherUpiIds: ['PRIYA@oksbi'] }, { upiId: 'priya@oksbi', otherUpiIds: ['priya'] }, { upiId: 'priya@oksbi', otherUpiIds: Array.from({ length: 10 }, (_, i) => `priya${i}@oksbi`) }]) assert.equal((await u.call('PUT', `/accounts/${bank.id}`, { ...details, ...bad })).status, 422)
  const cash = await u.account('Cash', 'cash', R(100))
  const spent = { type: 'expense', amountPaise: R(10), accountId: bank.id, categoryId: u.cat('Dining'), date: TODAY, merchant: 'Tea', method: 'upi' }
  const paid = await u.ok('POST', '/transactions', { ...spent, upiId: 'priya.home@okaxis' })
  assert.equal(paid.upiId, 'priya.home@okaxis')
  assert.equal((await u.ok('GET', '/transactions/defaults')).shops[0].upiId, 'priya.home@okaxis')
  assert.equal((await u.ok('PUT', `/transactions/${paid.id}`, { ...spent, note: 'x', version: 1 })).upiId, 'priya.home@okaxis')
  assert.equal((await u.ok('PUT', `/transactions/${paid.id}`, { ...spent, accountId: cash.id, version: 2 })).upiId, null)
  assert.deepEqual((await u.overview()).position.accounts.map(a => [a.name, a.type, a.balancePaise]), [['Bank', 'savings', R(100)], ['Cash', 'cash', R(90)]])
})

test('the month summary compares two finished months and counts only your share', async () => {
  const u = await newUser()
  const bank = await u.account('Bank', 'savings', R(50000))
  const spend = (name, amount, date, more) => u.post({ type: 'expense', amountPaise: R(amount), accountId: bank.id, categoryId: u.cat(name), date, ...more })
  const pay = (amount, date) => u.post({ type: 'income', amountPaise: R(amount), accountId: bank.id, categoryId: u.cat('Salary'), date })
  let s = await u.ok('GET', '/summary')
  assert.deepEqual([s.month, s.count, s.biggest, s.previous.recorded, s.categories], ['2037-02', 0, null, false, []])
  await pay(40000, '2037-01-31')
  await spend('Dining', 1000, '2037-01-10')
  await pay(42000, '2037-02-28')
  const big = await spend('Dining', 3000, '2037-02-05', { merchant: 'Party', shares: [{ name: 'Asha', amountPaise: R(1000) }] })
  await u.post({ type: 'refund', amountPaise: R(500), accountId: bank.id, categoryId: u.cat('Dining'), refundOfId: big.id, date: '2037-02-06' })
  for (const [i, name] of ['Groceries', 'Transport', 'Shopping', 'Utilities', 'Health'].entries()) await spend(name, 100 + i, '2037-02-07')
  await spend('Dining', 9999, '2037-03-01') // this month is not over
  await u.ok('PUT', '/budgets', { month: '2037-02', categoryId: u.cat('Dining'), limitPaise: R(1200) })
  await u.ok('PUT', '/budgets', { month: '2037-02', categoryId: u.cat('Groceries'), limitPaise: R(1200) })
  s = await u.ok('GET', '/summary?month=2037-02')
  assert.deepEqual([s.incomePaise, s.spentPaise, s.keptPaise, s.count], [R(42000), R(2010), R(39990), 8])
  assert.deepEqual(s.previous, { month: '2037-01', recorded: true, incomePaise: R(40000), spentPaise: R(1000), keptPaise: R(39000) })
  assert.deepEqual([s.categories.length, s.categories[0].name, s.categories[0].currentPaise, s.categories[0].previousPaise, s.otherCount, s.otherPaise], [5, 'Dining', R(1500), R(1000), 1, R(100)])
  assert.deepEqual([s.biggest.merchant, s.biggest.amountPaise, s.biggest.localDate], ['Party', R(2000), '2037-02-05'])
  assert.deepEqual([s.budgets, s.perDayPaise], [{ total: 2, kept: 1 }, Math.round(R(2010) / 28)])
  for (const month of ['2037-03', '2037-04']) assert.equal((await u.call('GET', `/summary?month=${month}`)).status, 422)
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
