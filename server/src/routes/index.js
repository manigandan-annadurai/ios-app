import { Router } from 'express'
import mongoose from 'mongoose'
import { transactionBook, XLSX_TYPE } from '../domain/book.js'
import { TRANSACTION_HEADER, transactionRow } from '../domain/csv.js'
import { AppError, notFound } from '../http/errors.js'
import { present } from '../http/respond.js'
import { clearCookie, loadSession, protectWrites, requireUser, setCookie } from '../http/session.js'
import { body, query } from '../http/validate.js'
import { Account, Category } from '../models/index.js'
import * as accounts from '../services/accounts.js'
import * as auth from '../services/auth.js'
import { accountsWithBalances } from '../services/balances.js'
import * as budgets from '../services/budgets.js'
import * as categories from '../services/categories.js'
import * as commitments from '../services/commitments.js'
import * as goals from '../services/goals.js'
import { idempotencyKey } from '../services/idempotency.js'
import { loadCalendar, loadOverview, loadReport, loadSummary, pastOrCurrentMonth } from '../services/overview.js'
import * as transactions from '../services/transactions.js'
import * as users from '../services/users.js'
import * as v from '../validation/schemas.js'

export const api = Router()
api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
api.use((_req, _res, next) => {
  if (mongoose.connection.readyState !== 1) throw new AppError(503, 'database_down', 'The database is not reachable. Try again shortly.')
  next()
})
api.use(loadSession, protectWrites, idempotencyKey)
for (const name of ['id', 'childId']) api.param(name, (_req, _res, next, value) => { if (!mongoose.isObjectIdOrHexString(value)) throw notFound('Record'); next() })

const send = (work, status = 200) => async (req, res) => {
  const result = await work(req)
  if (result === undefined || result === null) return res.status(204).end()
  res.status(status).json(present(result))
}

const sessionBody = (user, session) => ({ user: auth.publicUser(user), csrfToken: session.csrfToken })
const enter = async (req, res, user, status) => {
  if (req.session) await auth.endSession(req.session._id)
  const { token, session } = await auth.startSession(user._id)
  setCookie(res, token)
  res.status(status).json(sessionBody(user, session))
}
api.post('/auth/register', body(v.register), async (req, res) => enter(req, res, await auth.register(req.input, req.ip), 201))
api.post('/auth/login', body(v.login), async (req, res) => enter(req, res, await auth.login(req.input, req.ip), 200))
api.get('/auth/session', (req, res) => res.json(req.user ? sessionBody(req.user, req.session) : { user: null }))
api.post('/auth/logout', async (req, res) => {
  if (req.session) await auth.endSession(req.session._id)
  clearCookie(res)
  res.status(204).end()
})

api.use(requireUser)
api.patch('/me', body(v.settings), async (req, res) => res.json(auth.publicUser(await users.updateSettings(req.userId, req.input))))
api.post('/onboarding', body(v.onboarding), async (req, res) => res.status(201).json(auth.publicUser(await users.completeOnboarding(req.user, req.input))))

api.get('/overview', query(v.monthQuery), send(req => loadOverview(req.user, req.filters.month)))
api.get('/calendar', query(v.monthQuery), send(req => loadCalendar(req.user, req.filters.month)))
api.get('/reports', query(v.reportQuery), send(req => loadReport(req.user, req.filters)))
api.get('/summary', query(v.monthQuery), send(req => loadSummary(req.user, req.filters.month)))

api.get('/accounts', send(req => accountsWithBalances(req.userId)))
api.post('/accounts', body(v.account), send(req => accounts.createAccount(req.userId, req.input, req.idempotencyKey), 201))
api.get('/accounts/:id', send(req => accounts.getAccount(req.userId, req.params.id)))
api.put('/accounts/:id', body(v.accountUpdate), send(req => accounts.updateAccount(req.userId, req.params.id, req.input)))
api.delete('/accounts/:id', send(req => accounts.deleteAccount(req.userId, req.params.id)))
api.post('/accounts/:id/statements', body(v.statement), send(req => accounts.saveStatement(req.userId, req.params.id, req.input, transactions.todayFor(req.user)), 201))
api.put('/accounts/:id/statements/:childId', body(v.statement), send(req => accounts.saveStatement(req.userId, req.params.id, req.input, transactions.todayFor(req.user), req.params.childId)))
api.delete('/accounts/:id/statements/:childId', send(req => accounts.deleteStatement(req.userId, req.params.id, req.params.childId)))

api.get('/categories', send(req => categories.listCategories(req.userId)))
api.post('/categories', body(v.category), send(req => categories.createCategory(req.userId, req.input), 201))
api.patch('/categories/:id', body(v.categoryUpdate), send(req => categories.updateCategory(req.userId, req.params.id, req.input)))
api.delete('/categories/:id', send(req => categories.deleteCategory(req.userId, req.params.id)))

api.get('/transactions', query(v.transactionFilters), send(req => transactions.listTransactions(req.userId, req.filters)))
api.get('/owed', send(req => transactions.loadOwed(req.userId)))
api.get('/transactions/defaults', send(req => transactions.entryDefaults(req.userId)))
async function loadExport(req) {
  const [rows, accountList, categoryList] = await Promise.all([
    transactions.exportCursor(req.userId, req.filters), Account.find({ userId: req.userId }).lean(), Category.find({ userId: req.userId }).lean()
  ])
  const names = new Map([...accountList, ...categoryList].map(r => [String(r._id), r.name]))
  return { rows, nameOf: id => id ? names.get(String(id)) ?? '' : '' }
}
api.get('/transactions/export.xlsx', query(v.exportFilters), async (req, res) => {
  const { rows, nameOf } = await loadExport(req)
  const list = []
  for await (const t of rows) list.push(t)
  res.set({ 'Content-Type': XLSX_TYPE, 'Content-Disposition': `attachment; filename="transactions-${transactions.todayFor(req.user)}.xlsx"` })
  res.send(Buffer.from(transactionBook({ rows: list, nameOf, timezone: req.user.timezone })))
})
api.get('/transactions/export.csv', query(v.exportFilters), async (req, res) => {
  const { rows, nameOf } = await loadExport(req)
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="transactions-${transactions.todayFor(req.user)}.csv"` })
  res.write('\uFEFF' + TRANSACTION_HEADER)
  try {
    for await (const t of rows) {
      const more = res.write(transactionRow(t, nameOf, req.user.timezone))
      if (res.destroyed) break
      if (!more) await new Promise(resolve => { res.once('drain', resolve); res.once('close', resolve) })
    }
    res.end()
  } catch { res.destroy() } // a cut connection is a visible failure, a short file would not be
})
api.post('/transactions', body(v.transaction), send(req => transactions.createTransaction(req.user, req.input, req.idempotencyKey), 201))
api.get('/transactions/:id', send(req => transactions.getTransaction(req.userId, req.params.id)))
api.put('/transactions/:id', body(v.transactionUpdate), send(req => transactions.updateTransaction(req.user, req.params.id, req.input)))
api.delete('/transactions/:id', send(req => transactions.deleteTransaction(req.userId, req.params.id)))

api.get('/budgets', query(v.monthQuery), send(req => budgets.listBudgets(req.userId, req.filters.month ?? pastOrCurrentMonth(req.user))))
api.put('/budgets', body(v.budget), send(req => budgets.saveBudget(req.userId, req.input)))
api.post('/budgets/copy', body(v.budgetCopy), send(req => budgets.copyBudgets(req.userId, req.input.month)))
api.delete('/budgets/:id', send(req => budgets.deleteBudget(req.userId, req.params.id)))

api.get('/bills', send(async req => {
  const plan = await commitments.loadSchedule(req.user)
  return { ...plan, obligations: await commitments.loadObligations(req.user, plan) }
}))
api.post('/commitments', body(v.commitment), send(req => commitments.createCommitment(req.user, req.input, req.idempotencyKey), 201))
api.put('/commitments/:id', body(v.commitment), send(req => commitments.updateCommitment(req.user, req.params.id, req.input)))
api.post('/commitments/:id/stop', send(req => commitments.stopCommitment(req.user, req.params.id)))
api.delete('/commitments/:id', send(req => commitments.deleteCommitment(req.userId, req.params.id)))
api.patch('/occurrences/:id', body(v.occurrenceUpdate), send(req => commitments.updateOccurrence(req.userId, req.params.id, req.input)))
api.get('/occurrences/:id/candidates', send(req => commitments.paymentCandidates(req.userId, req.params.id)))
api.post('/occurrences/:id/payments', body(v.payment), send(req => commitments.payOccurrence(req.user, req.params.id, req.input, req.idempotencyKey), 201))
api.delete('/occurrences/:id/payments/:childId', send(req => commitments.unlinkPayment(req.userId, req.params.id, req.params.childId)))

api.get('/goals', send(req => goals.listGoals(req.user)))
api.post('/goals', body(v.goal), send(req => goals.createGoal(req.user, req.input, req.idempotencyKey), 201))
api.put('/goals/:id', body(v.goal), send(req => goals.updateGoal(req.user, req.params.id, req.input)))
api.delete('/goals/:id', send(req => goals.deleteGoal(req.userId, req.params.id)))
api.post('/goals/:id/entries', body(v.goalEntry), send(req => goals.addEntry(req.user, req.params.id, req.input, req.idempotencyKey), 201))
api.use((_req, _res) => { throw notFound('That address') })
