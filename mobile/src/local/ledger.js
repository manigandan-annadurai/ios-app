import { categoryKey, ONBOARDING_CATEGORY } from '@domain/categories.js'
import { transactionBook, XLSX_TYPE } from '@domain/book.js'
import { TRANSACTION_HEADER, transactionRow } from '@domain/csv.js'
import { addMonths, dateInMonth, localDate, monthOf, toInstant } from '@domain/dates.js'
import { isLiquid } from '@domain/ledger.js'
import { assertSafe, formatInr } from '@domain/money.js'
import { describeOwed, paybackProblem, sharedTotal, sharesProblem } from '@domain/sharing.js'
import { paidWithUpi } from '@domain/upi.js'
import { describeAccounts, describeDefaults, describeStatement } from '@domain/views.js'
import { conflict, invalid, notFound } from '@server/http/errors.js'
import { newId } from './database.js'
import { ensureOccurrences } from './planning.js'

export const clock = { now: () => new Date() }
export const profile = db => db.get('SELECT * FROM profile')
export const today = async db => localDate(clock.now(), (await profile(db)).timezone)
export const publicUser = p => ({ id: 'device', name: p.name, timezone: p.timezone, currency: p.currency, paydayDay: p.paydayDay, theme: p.theme, hideAmounts: p.hideAmounts, largeAmounts: p.largeAmounts, onboarded: Boolean(p.onboardedAt), since: p.onboardedAt?.slice(0, 10) ?? null })
export async function updateProfile(db, changes) {
  const keys = Object.keys(changes)
  if (keys.length) await db.run(`UPDATE profile SET ${keys.map(k => `${k} = ?`).join(', ')}`, ...Object.values(changes))
  return publicUser(await profile(db))
}

const isDuplicate = err => /unique/i.test(`${err?.message} ${err?.code}`)
// A retry returns the first result instead of creating a second record.
export async function createOnce(db, table, key, input, create) {
  const requestHash = JSON.stringify(input)
  if (key) {
    const existing = await db.get(`SELECT * FROM ${table} WHERE idempotencyKey = ?`, key)
    if (existing) {
      if (existing.requestHash !== requestHash) throw conflict('This submission key was already used for different details.', 'idempotency_mismatch')
      return hide(existing)
    }
  }
  return hide(await create(key ? { idempotencyKey: key, requestHash } : {}))
}
const hide = ({ requestHash, ...row }) => row

export async function completeOnboarding(db, input) {
  if ((await profile(db)).onboardedAt) throw conflict('Setup is already complete.', 'onboarded')
  const accounts = []
  for (const a of input.accounts) accounts.push(await createAccount(db, a))
  const date = await today(db)
  const month = monthOf(date)
  for (const { accountIndex, ...c } of input.commitments) {
    const category = await db.get(`SELECT id FROM categories WHERE kind = 'expense' ORDER BY nameKey = ? DESC, id LIMIT 1`, ONBOARDING_CATEGORY[c.kind])
    // A day that has already passed starts next month, so a new user never begins with a false arrear.
    await db.insert('commitments', { ...c, accountId: accounts[accountIndex].id, categoryId: category.id, intervalMonths: 1, firstMonth: dateInMonth(month, c.dayOfMonth) < date ? addMonths(month, 1) : month })
  }
  await ensureOccurrences(db, date)
  return updateProfile(db, { paydayDay: input.paydayDay, onboardedAt: clock.now().toISOString() })
}

// Categories
export const listCategories = async db => (await db.all('SELECT id, kind, name, icon, archived FROM categories ORDER BY kind, archived, id'))
const named = async work => { try { return await work() } catch (err) { if (isDuplicate(err)) throw conflict('A category with this name already exists.', 'duplicate'); throw err } }
export const createCategory = (db, input) => named(() => db.insert('categories', { ...input, nameKey: categoryKey(input.name) }))
export async function updateCategory(db, id, input) {
  if (!await db.get('SELECT id FROM categories WHERE id = ?', id)) throw notFound('Category')
  return named(() => db.update('categories', id, { ...input, ...(input.name && { nameKey: categoryKey(input.name) }) }))
}
export async function deleteCategory(db, id) {
  if (!await db.get('SELECT id FROM categories WHERE id = ?', id)) throw notFound('Category')
  for (const table of ['transactions', 'budgets', 'commitments']) {
    if (await db.get(`SELECT id FROM ${table} WHERE categoryId = ? LIMIT 1`, id)) throw conflict('This category is in use. Archive it instead to keep your history.', 'in_use')
  }
  await db.run('DELETE FROM categories WHERE id = ?', id)
}

// Accounts
const toMap = (rows, key = 'accountId') => new Map(rows.map(r => [r[key], assertSafe(r.total)]))
export async function currentStatements(db) {
  const rows = await db.all(`SELECT s.*, (SELECT COALESCE(SUM(t.amountPaise), 0) FROM transactions t WHERE t.type = 'repayment' AND t.toAccountId = s.accountId AND t.localDate >= s.statementDate) AS repaid
    FROM statements s WHERE s.statementDate = (SELECT MAX(statementDate) FROM statements WHERE accountId = s.accountId)`)
  return rows.map(({ repaid, ...s }) => describeStatement(s, repaid))
}
export async function listAccounts(db) {
  const accounts = await db.all('SELECT id, name, type, openingPaise, creditLimitPaise, upiId, otherUpiIds, archived, createdAt FROM accounts ORDER BY archived, createdAt, id')
  const effects = toMap(await db.all('SELECT accountId, SUM(deltaPaise) AS total FROM effects GROUP BY accountId'))
  const reserved = toMap(await db.all(`SELECT accountId, SUM(CASE kind WHEN 'contribution' THEN amountPaise ELSE -amountPaise END) AS total FROM goal_entries GROUP BY accountId`))
  return describeAccounts({ accounts, effects, reserved, statements: await currentStatements(db) })
}
const findAccount = async (db, id) => { const a = (await listAccounts(db)).find(x => x.id === id); if (!a) throw notFound('Account'); return a }
export async function getAccount(db, id) {
  const account = await findAccount(db, id)
  if (account.type !== 'credit') return account
  return {
    ...account, statements: await db.all('SELECT * FROM statements WHERE accountId = ? ORDER BY statementDate DESC LIMIT 24', id),
    payments: (await db.all(`SELECT * FROM transactions WHERE type = 'repayment' AND toAccountId = ? ORDER BY localDate DESC, occurredAt DESC, id DESC LIMIT 50`, id)).map(hide)
  }
}
export const createAccount = (db, input, key) => createOnce(db, 'accounts', key, input, extra => db.insert('accounts', { ...input, ...extra, createdAt: clock.now().toISOString() }))
export async function updateAccount(db, id, input) {
  const account = await findAccount(db, id)
  if ((account.type === 'credit') !== (input.type === 'credit')) throw invalid('A credit card and a cash account cannot be swapped. Add a new account instead.', 'type')
  if (input.archived && !account.archived) {
    if (account.balancePaise !== 0) throw conflict('Bring the balance to ₹0 before archiving this account.')
    if (account.reservedPaise) throw conflict('Withdraw the goal money held here before archiving this account.')
    if (await db.get('SELECT id FROM commitments WHERE accountId = ? AND stoppedOn IS NULL LIMIT 1', id)) throw conflict('An active commitment uses this account. Change or stop it first.')
  }
  return hide(await db.update('accounts', id, input))
}
export async function deleteAccount(db, id) {
  await findAccount(db, id)
  const used = await db.value(`SELECT EXISTS (SELECT 1 FROM transactions WHERE accountId = ?1 OR toAccountId = ?1) OR EXISTS (SELECT 1 FROM commitments WHERE accountId = ?1) OR EXISTS (SELECT 1 FROM goal_entries WHERE accountId = ?1)`.replaceAll('?1', '?'), id, id, id, id)
  if (used) throw conflict('This account has history. Archive it instead to keep your records correct.', 'in_use')
  await db.run('DELETE FROM accounts WHERE id = ?', id)
}
export async function saveStatement(db, accountId, input, statementId) {
  const account = await findAccount(db, accountId)
  if (account.type !== 'credit') throw invalid('Only credit cards have statements.')
  if (input.statementDate > await today(db)) throw invalid('The statement date cannot be in the future.', 'statementDate')
  if (statementId && !await db.get('SELECT id FROM statements WHERE id = ? AND accountId = ?', statementId, accountId)) throw notFound('Statement')
  try { return statementId ? await db.update('statements', statementId, input) : await db.insert('statements', { ...input, accountId }) } catch (err) {
    if (isDuplicate(err)) throw invalid('A statement with this date already exists.', 'statementDate')
    throw err
  }
}
export async function deleteStatement(db, accountId, id) {
  if (!await db.get('SELECT id FROM statements WHERE id = ? AND accountId = ?', id, accountId)) throw notFound('Statement')
  await db.run('DELETE FROM statements WHERE id = ?', id)
}

// Transactions
const refunded = (db, id, except = '') => db.value('SELECT COALESCE(SUM(amountPaise), 0) FROM transactions WHERE refundOfId = ? AND id <> ?', id, except)
// What was paid back, by share.
const paidBack = async (db, clause = '1 = 1', ...values) => toMap(await db.all(`SELECT shareId, SUM(amountPaise) AS total FROM transactions WHERE type = 'payback' AND ${clause} GROUP BY shareId`, ...values), 'shareId')
const stopOn = problem => { if (problem) throw invalid(problem.message, problem.field) }
async function resolve(db, input, existing) {
  const { type } = input
  const find = (table, id) => id ? db.get(`SELECT * FROM ${table} WHERE id = ?`, id) : null
  const account = await find('accounts', input.accountId)
  const toAccount = await find('accounts', input.toAccountId)
  const category = await find('categories', input.categoryId)
  if (!account) throw invalid('Choose one of your accounts.', 'accountId')
  if (input.toAccountId && !toAccount) throw invalid('Choose one of your accounts.', 'toAccountId')
  if (input.categoryId && !category) throw invalid('Choose one of your categories.', 'categoryId')
  if (account.archived && existing?.accountId !== account.id) throw invalid('This account is archived.', 'accountId')
  if (toAccount?.archived && existing?.toAccountId !== toAccount.id) throw invalid('This account is archived.', 'toAccountId')
  if (category?.archived && existing?.categoryId !== category.id) throw invalid('This category is archived.', 'categoryId')
  if (type === 'transfer' && !(isLiquid(account) && isLiquid(toAccount))) throw invalid('Transfers move money between cash and savings. Use a repayment for a card.', 'toAccountId')
  if (type === 'repayment' && !isLiquid(account)) throw invalid('Repay from cash or savings.', 'accountId')
  if (type === 'repayment' && toAccount.type !== 'credit') throw invalid('Choose a credit card to repay.', 'toAccountId')
  if (type === 'income' && !isLiquid(account)) throw invalid('Income goes to cash or savings. Record card credits as refunds.', 'accountId')
  if (type === 'payback' && !isLiquid(account)) throw invalid('Choose the cash or savings account it came into.', 'accountId')
  if (category && category.kind !== (type === 'income' ? 'income' : 'expense')) throw invalid('This category does not fit the transaction type.', 'categoryId')

  const now = clock.now()
  const { timezone } = await profile(db)
  const date = localDate(now, timezone)
  if (input.date > date) throw invalid('Transactions cannot be dated in the future. Use a commitment for upcoming bills.', 'date')
  const occurredAt = existing && !input.time && existing.localDate === input.date ? new Date(existing.occurredAt)
    : input.time ? toInstant(input.date, input.time, timezone) : input.date === date ? now : toInstant(input.date, '12:00', timezone)
  if (occurredAt > now) throw invalid('This time has not happened yet.', 'time')
  if (input.refundOfId) {
    const original = await db.get(`SELECT * FROM transactions WHERE id = ? AND type = 'expense'`, input.refundOfId)
    if (!original) throw invalid('Choose one of your expenses.', 'refundOfId')
    if (original.categoryId !== input.categoryId) throw invalid('A linked refund uses the category of the original expense.', 'categoryId')
    if (input.date < original.localDate) throw invalid('A refund cannot be earlier than the expense.', 'date')
    const left = original.amountPaise - original.sharedPaise - await refunded(db, original.id, existing?.id)
    if (input.amountPaise > left) throw invalid(`Only ${formatInr(left)} of this expense is left to refund.`, 'amountPaise')
  }
  const { date: day, time, version, shares = [], ...fields } = input
  if (type === 'payback') {
    const expense = await db.get(`SELECT * FROM transactions WHERE id = ? AND type = 'expense'`, input.shareOfId)
    const share = expense?.shares.find(s => s.id === input.shareId)
    const paid = await paidBack(db, 'shareId = ? AND id <> ?', input.shareId, existing?.id ?? '')
    stopOn(paybackProblem({ expense, share, amountPaise: input.amountPaise, date: day, paidPaise: paid.get(input.shareId) ?? 0 }))
    fields.merchant = share.name
  }
  const previous = existing?.shares ?? []
  if (shares.length || previous.length) stopOn(sharesProblem({ shares, previous, amountPaise: input.amountPaise, refundedPaise: existing?.refundedPaise, paidOf: previous.length ? await paidBack(db, 'shareOfId = ?', existing.id) : undefined }))
  return { ...fields, upiId: paidWithUpi(input, existing), occurredAt: occurredAt.toISOString(), localDate: day, sharedPaise: sharedTotal(shares), shares: shares.map(s => ({ ...s, id: s.id ?? newId() })) }
}
export const createTransaction = (db, input, key, extraInput = {}) => createOnce(db, 'transactions', key, { ...input, ...extraInput }, async extra =>
  db.insert('transactions', { ...await resolve(db, input), ...extraInput, ...extra, createdAt: clock.now().toISOString() }))
export async function getTransaction(db, id) {
  const row = await db.get('SELECT * FROM transactions WHERE id = ?', id)
  if (!row) throw notFound('Transaction')
  return { ...hide(row), refundedPaise: await refunded(db, id) }
}
export async function updateTransaction(db, id, input) {
  const existing = await getTransaction(db, id)
  if (existing.version !== input.version) throw conflict('This transaction changed somewhere else. Reload it and try again.', 'stale')
  if (existing.refundedPaise > 0) {
    if (input.type !== 'expense') throw invalid('This expense has refunds linked to it, so its type cannot change.', 'type')
    if (input.amountPaise < existing.refundedPaise) throw invalid(`${formatInr(existing.refundedPaise)} was already refunded. Enter at least that much.`, 'amountPaise')
    if (input.categoryId !== existing.categoryId) throw invalid('This expense has linked refunds, so its category cannot change.', 'categoryId')
    if (await db.get('SELECT id FROM transactions WHERE refundOfId = ? AND localDate < ? LIMIT 1', id, input.date)) throw invalid('This expense cannot be later than its refund.', 'date')
  }
  if (existing.sharedPaise > 0 && await db.get('SELECT id FROM transactions WHERE shareOfId = ? AND localDate < ? LIMIT 1', id, input.date)) throw invalid('This expense cannot be later than the money paid back for it.', 'date')
  if (existing.occurrenceId) {
    if (input.type !== existing.type) throw invalid('This payment is linked to a bill, so its type cannot change. Unlink it first.', 'type')
    const due = await db.value('SELECT o.amountPaise - COALESCE((SELECT SUM(amountPaise) FROM transactions WHERE occurrenceId = o.id AND id <> ?), 0) FROM occurrences o WHERE o.id = ?', id, existing.occurrenceId)
    if (input.amountPaise > due) throw invalid(`The linked bill has ${formatInr(due)} due. Adjust the bill or unlink it first.`, 'amountPaise')
  }
  return hide(await db.update('transactions', id, { ...await resolve(db, input, existing), version: existing.version + 1 }))
}
export async function deleteTransaction(db, id) {
  if ((await getTransaction(db, id)).refundedPaise > 0) throw conflict('This expense has a linked refund. Delete the refund first.', 'has_refunds')
  if (await db.get('SELECT id FROM transactions WHERE shareOfId = ? LIMIT 1', id)) throw conflict('Someone has paid you back for this expense. Delete that payment first.', 'has_paybacks')
  await db.run('DELETE FROM transactions WHERE id = ?', id)
}

function where(f) {
  const parts = ['1 = 1']
  const values = []
  const add = (sql, ...v) => { parts.push(sql); values.push(...v) }
  if (f.types?.length) add(`t.type IN (${f.types.map(() => '?').join(', ')})`, ...f.types)
  if (f.accountId) add('(t.accountId = ? OR t.toAccountId = ?)', f.accountId, f.accountId)
  if (f.categoryId) add('t.categoryId = ?', f.categoryId)
  if (f.method) add('t.method = ?', f.method)
  if (f.from) add('t.localDate >= ?', f.from)
  if (f.to) add('t.localDate <= ?', f.to)
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`
    add(`(t.merchant LIKE ? ESCAPE '\\' OR t.note LIKE ? ESCAPE '\\' OR t.categoryId IN (SELECT id FROM categories WHERE name LIKE ? ESCAPE '\\'))`, like, like, like)
  }
  return [parts.join(' AND '), values]
}
export const HAS_RECEIPT = 'EXISTS (SELECT 1 FROM receipts r WHERE r.transactionId = t.id) AS hasReceipt'
const ORDER = 'ORDER BY t.localDate DESC, t.occurredAt DESC, t.id DESC'
export async function listTransactions(db, { page, limit, ...filters }) {
  const [clause, values] = where(filters)
  const items = (await db.all(`SELECT t.*, ${HAS_RECEIPT} FROM transactions t WHERE ${clause} ${ORDER} LIMIT ? OFFSET ?`, ...values, limit, (page - 1) * limit)).map(hide)
  const groups = await db.all(`SELECT t.type AS type, COUNT(*) AS count, SUM(t.amountPaise - t.sharedPaise) AS total FROM transactions t WHERE ${clause} GROUP BY t.type`, ...values)
  const of = type => groups.find(g => g.type === type)?.total ?? 0
  const count = groups.reduce((n, g) => n + g.count, 0)
  return { items, page, limit, count, pages: Math.max(1, Math.ceil(count / limit)), netSpendingPaise: of('expense') - of('refund'), incomePaise: of('income') }
}
async function exportRows(db, filters) {
  const [clause, values] = where(filters)
  const names = new Map([...await db.all('SELECT id, name FROM accounts'), ...await db.all('SELECT id, name FROM categories')].map(r => [r.id, r.name]))
  return { rows: await db.all(`SELECT t.* FROM transactions t WHERE ${clause} ${ORDER}`, ...values), nameOf: id => names.get(id) ?? '', timezone: (await profile(db)).timezone }
}
export async function exportTransactions(db, filters) {
  const { rows, nameOf, timezone } = await exportRows(db, filters)
  return { name: `transactions-${await today(db)}.csv`, type: 'text/csv', text: '\uFEFF' + TRANSACTION_HEADER + rows.map(t => transactionRow(t, nameOf, timezone)).join('') }
}
export const exportBook = async (db, filters) => ({ name: `transactions-${await today(db)}.xlsx`, type: XLSX_TYPE, bytes: transactionBook(await exportRows(db, filters)) })
export const entryDefaults = async db => describeDefaults(await db.all(`SELECT accountId, categoryId, method, merchant, upiId FROM transactions WHERE type = 'expense' ORDER BY createdAt DESC, id DESC LIMIT 500`))
export async function loadOwed(db) {
  const expenses = await db.all('SELECT id, shares, merchant, categoryId, localDate FROM transactions WHERE sharedPaise > 0 ORDER BY localDate, id')
  return describeOwed({ expenses, paidOf: await paidBack(db) })
}

// One photo for each transaction, kept as a small JPEG in the database so a backup and a deletion take it along.
export const MAX_RECEIPT = 1_000_000
export const isReceipt = image => typeof image === 'string' && image.length <= MAX_RECEIPT && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)
export const getReceipt = (db, id) => db.get('SELECT image FROM receipts WHERE transactionId = ?', id)
export async function saveReceipt(db, id, { image }) {
  await getTransaction(db, id)
  if (!isReceipt(image)) throw invalid('This photo cannot be saved. Choose another one.', 'image')
  await db.run('INSERT OR REPLACE INTO receipts (transactionId, image) VALUES (?, ?)', id, image)
}
export const deleteReceipt = (db, id) => db.run('DELETE FROM receipts WHERE transactionId = ?', id)
