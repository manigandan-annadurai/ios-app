import { addDays, addMonths, monthEnd, monthOf, monthStart } from '@domain/dates.js'
import { isLiquid } from '@domain/ledger.js'
import { formatInr } from '@domain/money.js'
import { comparisonPeriod, compareCategories, cumulative } from '@domain/period.js'
import { schedule } from '@domain/recurrence.js'
import { describeMonth } from '@domain/summary.js'
import { describeBudgets, describeGoal, describeObligations, describePosition, describeSchedule, heldIn, isIncoming } from '@domain/views.js'
import { describeCalendar, describeDays, describeWeek, weekPeriods } from '@domain/week.js'
import { conflict, invalid, notFound } from '@server/http/errors.js'
import { clock, createOnce, createTransaction, currentStatements, HAS_RECEIPT, listAccounts, loadOwed, profile, today } from './ledger.js'
import { newId } from './database.js'

// Commitments and their dates
export async function ensureOccurrences(db, date) {
  const through = addDays(date, 62)
  for (const c of await db.all('SELECT * FROM commitments WHERE stoppedOn IS NULL')) {
    const known = new Set((await db.all('SELECT period FROM occurrences WHERE commitmentId = ?', c.id)).map(o => o.period))
    for (const { period, dueDate, number } of schedule(c, through)) {
      if (!known.has(period)) await db.run('INSERT OR IGNORE INTO occurrences (id, commitmentId, period, number, dueDate, amountPaise) VALUES (?, ?, ?, ?, ?, ?)', newId(), c.id, period, number, dueDate, c.amountPaise)
    }
  }
}
export async function loadBills(db) {
  const date = await today(db)
  await ensureOccurrences(db, date)
  const paid = new Map()
  for (const t of await db.all('SELECT id, occurrenceId, amountPaise, localDate, accountId FROM transactions WHERE occurrenceId IS NOT NULL ORDER BY localDate, id')) {
    const entry = paid.get(t.occurrenceId) ?? { paid: 0, payments: [] }
    entry.paid += t.amountPaise
    entry.payments.push({ id: t.id, amountPaise: t.amountPaise, localDate: t.localDate, accountId: t.accountId })
    paid.set(t.occurrenceId, entry)
  }
  const cards = await db.all(`SELECT id, name FROM accounts WHERE type = 'credit'`)
  const plan = describeSchedule({
    today: date, paid, cardIds: cards.map(c => c.id),
    commitments: (await db.all('SELECT * FROM commitments ORDER BY stoppedOn IS NOT NULL, stoppedOn, dayOfMonth, id')).map(({ requestHash, ...c }) => c), occurrences: await db.all('SELECT * FROM occurrences ORDER BY dueDate, id')
  })
  return { ...plan, obligations: describeObligations({ ...plan, statements: await currentStatements(db), cards }) }
}
async function checkReferences(db, input) {
  const account = await db.get('SELECT * FROM accounts WHERE id = ? AND archived = 0', input.accountId)
  const category = await db.get('SELECT * FROM categories WHERE id = ? AND archived = 0', input.categoryId)
  if (!account) throw invalid('Choose one of your active accounts.', 'accountId')
  if (!category) throw invalid('Choose one of your active categories.', 'categoryId')
  if (category.kind !== (isIncoming(input) ? 'income' : 'expense')) throw invalid('This category does not fit the commitment.', 'categoryId')
  if (isIncoming(input) && account.type === 'credit') throw invalid('Salary goes to cash or savings.', 'accountId')
}
export const createCommitment = (db, input, key) => createOnce(db, 'commitments', key, input, async extra => {
  await checkReferences(db, input)
  const row = await db.insert('commitments', { ...input, ...extra })
  await ensureOccurrences(db, await today(db))
  return row
})
const UNPAID = 'id NOT IN (SELECT occurrenceId FROM transactions WHERE occurrenceId IS NOT NULL)'
export async function updateCommitment(db, id, input) {
  const existing = await db.get('SELECT * FROM commitments WHERE id = ?', id)
  if (!existing) throw notFound('Commitment')
  if (existing.stoppedOn) throw conflict('This commitment has stopped. Add a new one instead.')
  await checkReferences(db, input)
  const lastPaid = await db.value('SELECT MAX(number) FROM occurrences WHERE commitmentId = ? AND id IN (SELECT occurrenceId FROM transactions WHERE occurrenceId IS NOT NULL)', id)
  if (lastPaid) {
    if (['firstMonth', 'intervalMonths'].some(f => existing[f] !== input[f]) || isIncoming(existing) !== isIncoming(input)) throw conflict('Payments are linked to this schedule, so its start and frequency are fixed. Stop it and add a new one.')
    if (input.instalments && lastPaid > input.instalments) throw invalid(`Instalment ${lastPaid} already has a payment.`, 'instalments')
  }
  const date = await today(db)
  const { requestHash, ...row } = await db.update('commitments', id, input)
  // With payments on record, past arrears keep the terms they had. Only what is still ahead is rebuilt.
  if (lastPaid) await db.run(`DELETE FROM occurrences WHERE commitmentId = ? AND dueDate >= ? AND adjusted = 0 AND skipped = 0 AND ${UNPAID}`, id, date)
  else await db.run('DELETE FROM occurrences WHERE commitmentId = ?', id)
  await ensureOccurrences(db, date)
  return row
}
export async function stopCommitment(db, id) {
  if (!await db.get('SELECT id FROM commitments WHERE id = ? AND stoppedOn IS NULL', id)) throw notFound('Active commitment')
  const date = await today(db)
  await db.run(`DELETE FROM occurrences WHERE commitmentId = ? AND dueDate >= ? AND ${UNPAID}`, id, date)
  const { requestHash, ...row } = await db.update('commitments', id, { stoppedOn: date })
  return row
}
export async function deleteCommitment(db, id) {
  if (!await db.get('SELECT id FROM commitments WHERE id = ?', id)) throw notFound('Commitment')
  if (await db.get('SELECT id FROM transactions WHERE occurrenceId IN (SELECT id FROM occurrences WHERE commitmentId = ?) LIMIT 1', id)) throw conflict('Payments are linked to this commitment. Stop it instead to keep the history.', 'in_use')
  await db.run('DELETE FROM commitments WHERE id = ?', id)
}
async function findBill(db, id) {
  const bill = await db.get(`SELECT o.*, c.kind, c.name, c.categoryId, (SELECT COALESCE(SUM(amountPaise), 0) FROM transactions WHERE occurrenceId = o.id) AS paid FROM occurrences o JOIN commitments c ON c.id = o.commitmentId WHERE o.id = ?`, id)
  if (!bill) throw notFound('Bill')
  return { ...bill, type: isIncoming(bill) ? 'income' : 'expense', remaining: bill.amountPaise - bill.paid }
}
export async function updateOccurrence(db, id, input) {
  const { paid } = await findBill(db, id)
  if (input.skipped && paid > 0) throw conflict('This bill has a payment. Unlink the payment before skipping it.')
  if (input.amountPaise && input.amountPaise < paid) throw invalid(`${formatInr(paid)} is already paid. Enter at least that much.`, 'amountPaise')
  return db.update('occurrences', id, { ...input, ...(input.amountPaise && { adjusted: true }) })
}
export async function payOccurrence(db, id, input, key) {
  const bill = await findBill(db, id)
  const replay = key && await db.get('SELECT id FROM transactions WHERE idempotencyKey = ?', key)
  const check = amount => {
    if (replay) return
    if (bill.skipped) throw conflict('This bill is skipped. Restore it first.')
    if (bill.remaining <= 0) throw conflict('This bill is already paid.', 'already_paid')
    if (amount > bill.remaining) throw invalid(`Only ${formatInr(bill.remaining)} remains. Adjust the bill amount first if it was higher.`, 'amountPaise')
  }
  if (!input.transactionId) {
    check(input.amountPaise)
    return createTransaction(db, { type: bill.type, ...input, toAccountId: null, refundOfId: null, categoryId: bill.categoryId, merchant: bill.name }, key, { occurrenceId: id })
  }
  const { requestHash, ...existing } = await db.get('SELECT * FROM transactions WHERE id = ?', input.transactionId) ?? {}
  if (!existing.id) throw notFound('Transaction')
  if (existing.occurrenceId === id) return existing
  if (existing.occurrenceId) throw conflict('This transaction already pays another bill.')
  if (existing.type !== bill.type) throw invalid(`Choose an ${bill.type} transaction.`, 'transactionId')
  check(existing.amountPaise)
  await db.update('transactions', existing.id, { occurrenceId: id, version: existing.version + 1 })
  return { ...existing, occurrenceId: id, version: existing.version + 1 }
}
export async function unlinkPayment(db, id, transactionId) {
  if (!await db.get('SELECT id FROM transactions WHERE id = ? AND occurrenceId = ?', transactionId, id)) throw notFound('Payment')
  await db.run('UPDATE transactions SET occurrenceId = NULL, version = version + 1 WHERE id = ?', transactionId)
}
export async function paymentCandidates(db, id) {
  const bill = await findBill(db, id)
  return (await db.all('SELECT * FROM transactions WHERE type = ? AND occurrenceId IS NULL AND amountPaise <= ? AND localDate >= ? ORDER BY localDate DESC, occurredAt DESC, id DESC LIMIT 30', bill.type, bill.remaining, addDays(bill.dueDate, -45))).map(({ requestHash, ...t }) => t)
}

// Spending
const NET = `SUM(CASE type WHEN 'expense' THEN amountPaise - sharedPaise ELSE -amountPaise END)`
const SPENDING = `FROM transactions WHERE type IN ('expense', 'refund') AND localDate BETWEEN ? AND ?`
const byCategory = (db, from, to) => db.all(`SELECT categoryId, ${NET} AS netPaise, COUNT(*) AS count ${SPENDING} GROUP BY categoryId ORDER BY netPaise DESC, categoryId`, from, to)
const byDay = async (db, from, to) => new Map((await db.all(`SELECT localDate, ${NET} AS net ${SPENDING} GROUP BY localDate`, from, to)).map(r => [r.localDate, r.net]))
async function compareSpending(db, month) {
  const period = comparisonPeriod(month, await today(db))
  return compareCategories({ period, now: await byCategory(db, period.from, period.to), before: await byCategory(db, period.previousFrom, period.previousTo), categories: await db.all('SELECT * FROM categories') })
}
async function weeklySummary(db) {
  const categories = await db.all('SELECT id, name FROM categories')
  const of = async (period, live) => describeWeek({ period, live, categories, now: await byCategory(db, period.from, period.to), before: await byCategory(db, period.previousFrom, period.previousTo) })
  const date = await today(db)
  const { current, last } = weekPeriods(date)
  const days = describeDays({ today: date, now: await byDay(db, current.from, current.to), before: await byDay(db, last.from, last.to) })
  return { current: await of(current, true), last: await of(last, false), days }
}
async function monthlyTotals(db, lastMonth, count) {
  const first = addMonths(lastMonth, 1 - count)
  const range = [monthStart(first), monthEnd(lastMonth)]
  const types = await db.all('SELECT substr(localDate, 1, 7) AS month, type, SUM(amountPaise - sharedPaise) AS total FROM transactions WHERE localDate BETWEEN ? AND ? GROUP BY month, type', ...range)
  const cash = await db.all(`SELECT substr(e.localDate, 1, 7) AS month, SUM(e.deltaPaise) AS total FROM effects e JOIN accounts a ON a.id = e.accountId WHERE a.type IN ('cash', 'savings') AND e.localDate BETWEEN ? AND ? GROUP BY month`, ...range)
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(first, i)
    const of = type => types.find(r => r.month === month && r.type === type)?.total ?? 0
    return { month, incomePaise: of('income'), netSpendingPaise: of('expense') - of('refund'), cashFlowPaise: cash.find(r => r.month === month)?.total ?? 0 }
  })
}
async function pastOrCurrentMonth(db, month) {
  const current = monthOf(await today(db))
  if (month && month > current) throw invalid('Choose this month or an earlier one.', 'month')
  return month ?? current
}
export async function loadOverview(db, requested) {
  const month = await pastOrCurrentMonth(db, requested)
  const comparison = await compareSpending(db, month)
  const { period } = comparison
  const [monthTotals] = await monthlyTotals(db, month, 1)
  const { obligations } = await loadBills(db)
  const date = await today(db)
  const spentToday = await db.all(`SELECT id, type, amountPaise, sharedPaise, accountId, refundOfId FROM transactions WHERE localDate = ? AND type IN ('expense', 'refund') AND occurrenceId IS NULL`, date)
  const recent = await db.all(`SELECT t.*, ${HAS_RECEIPT} FROM transactions t WHERE localDate BETWEEN ? AND ? ORDER BY localDate DESC, occurredAt DESC, id DESC LIMIT 8`, monthStart(month), monthEnd(month))
  return {
    month, ...comparison, monthTotals, recent: recent.map(({ requestHash, ...t }) => t),
    position: describePosition({ today: date, paydayDay: (await profile(db)).paydayDay, accounts: await listAccounts(db), obligations, spentToday }),
    series: cumulative({ period, now: await byDay(db, period.from, period.to), before: await byDay(db, period.previousFrom, period.previousTo) }),
    budgetAlerts: (await listBudgets(db, month)).items.filter(b => b.status !== 'ok'), hasTransactions: Boolean(await db.get('SELECT id FROM transactions LIMIT 1')),
    week: await weeklySummary(db), owedPaise: (await loadOwed(db)).totalPaise
  }
}
export async function loadCalendar(db, requested) {
  const month = await pastOrCurrentMonth(db, requested)
  const range = [monthStart(month), monthEnd(month)]
  const came = await db.all("SELECT localDate, SUM(amountPaise) AS total FROM transactions WHERE type IN ('income', 'payback') AND localDate BETWEEN ? AND ? GROUP BY localDate", ...range)
  return describeCalendar({ month, spent: await byDay(db, ...range), came: new Map(came.map(r => [r.localDate, r.total])) })
}
export async function loadReport(db, { month: requested, months }) {
  const month = await pastOrCurrentMonth(db, requested)
  return { month, ...await compareSpending(db, month), trend: await monthlyTotals(db, month, months) }
}

// Only months that have ended, so the comparison is always between two whole months.
export async function loadSummary(db, requested) {
  const current = monthOf(await today(db))
  const month = requested ?? addMonths(current, -1)
  if (month >= current) throw invalid('Choose a month that has ended.', 'month')
  const range = [monthStart(month), monthEnd(month)]
  return describeMonth({
    month, comparison: await compareSpending(db, month), trend: await monthlyTotals(db, month, 2), budgets: (await listBudgets(db, month)).items,
    count: await db.value('SELECT COUNT(*) FROM transactions WHERE localDate BETWEEN ? AND ?', ...range),
    biggest: await db.get(`SELECT merchant, categoryId, amountPaise - sharedPaise AS amountPaise, localDate FROM transactions WHERE type = 'expense' AND localDate BETWEEN ? AND ? ORDER BY amountPaise - sharedPaise DESC, id LIMIT 1`, ...range)
  })
}

// Budgets
export async function listBudgets(db, requested) {
  const month = requested ?? monthOf(await today(db))
  return describeBudgets({
    month, budgets: await db.all('SELECT * FROM budgets WHERE month = ?', month), spending: await byCategory(db, monthStart(month), monthEnd(month)),
    canCopy: Boolean(await db.get('SELECT id FROM budgets WHERE month = ? LIMIT 1', addMonths(month, -1)))
  })
}
export async function saveBudget(db, { month, categoryId, limitPaise }) {
  if (!await db.get(`SELECT id FROM categories WHERE id = ? AND kind = 'expense'`, categoryId)) throw invalid('Choose one of your expense categories.', 'categoryId')
  const existing = await db.get('SELECT id FROM budgets WHERE month = ? AND categoryId = ?', month, categoryId)
  return existing ? db.update('budgets', existing.id, { limitPaise }) : db.insert('budgets', { month, categoryId, limitPaise })
}
export async function deleteBudget(db, id) {
  if (!await db.get('SELECT id FROM budgets WHERE id = ?', id)) throw notFound('Budget')
  await db.run('DELETE FROM budgets WHERE id = ?', id)
}
export async function copyBudgets(db, month) {
  for (const b of await db.all('SELECT * FROM budgets WHERE month = ?', addMonths(month, -1))) await db.run('INSERT OR IGNORE INTO budgets (id, month, categoryId, limitPaise) VALUES (?, ?, ?, ?)', newId(), month, b.categoryId, b.limitPaise)
}

// Goals
async function describe(db, { requestHash, ...goal }) {
  const entries = (await db.all('SELECT * FROM goal_entries WHERE goalId = ? ORDER BY id', goal.id)).map(({ requestHash: _h, goalId, ...e }) => e)
  return describeGoal({ ...goal, entries }, await today(db))
}
const findGoal = async (db, id) => { const g = await db.get('SELECT * FROM goals WHERE id = ?', id); if (!g) throw notFound('Goal'); return g }
export async function listGoals(db) {
  const result = []
  for (const g of await db.all('SELECT * FROM goals ORDER BY createdAt, id')) result.push(await describe(db, g))
  return result
}
export const createGoal = async (db, input, key) => describe(db, await createOnce(db, 'goals', key, input, extra => db.insert('goals', { ...input, ...extra, createdAt: clock.now().toISOString() })))
export async function updateGoal(db, id, input) { await findGoal(db, id); return describe(db, await db.update('goals', id, input)) }
export async function deleteGoal(db, id) { await findGoal(db, id); await db.run('DELETE FROM goals WHERE id = ?', id) }
export async function addEntry(db, id, input, key) {
  const goal = await findGoal(db, id)
  await createOnce(db, 'goal_entries', key, input, async extra => {
    if (input.date > await today(db)) throw invalid('The date cannot be in the future.', 'date')
    const account = (await listAccounts(db)).find(a => a.id === input.accountId)
    if (!account || !isLiquid(account) || account.archived) throw invalid('Choose one of your cash or savings accounts.', 'accountId')
    if (input.kind === 'contribution') {
      const free = Math.max(0, account.freePaise)
      if (input.amountPaise > free) throw invalid(`${account.name} has ${formatInr(free)} that is not reserved yet.`, 'amountPaise')
    } else {
      const held = heldIn(await db.all('SELECT * FROM goal_entries WHERE goalId = ?', id), account.id)
      if (input.amountPaise > held) throw invalid(`This goal holds ${formatInr(held)} in ${account.name}.`, 'amountPaise')
    }
    return db.insert('goal_entries', { ...input, ...extra, goalId: id })
  })
  return describe(db, goal)
}
