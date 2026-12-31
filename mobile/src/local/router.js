// Answers the same paths as the web API, so every shared screen works unchanged.
import { AppError, notFound } from '@server/http/errors.js'
import * as v from '@server/validation/schemas.js'
import { z } from 'zod'
import * as l from './ledger.js'
import * as p from './planning.js'

const parse = (schema, input) => {
  const result = schema.safeParse(input ?? {})
  if (result.success) return result.data
  const fields = {}
  for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message
  throw new AppError(422, 'validation', Object.values(fields)[0], fields)
}
// [method, path, handler({ db, id, childId, input, key }), schema]
const ROUTES = [
  ['GET', '/auth/session', async r => ({ user: l.publicUser(await l.profile(r.db)) })],
  ['PATCH', '/me', r => l.updateProfile(r.db, r.input), v.settings], ['POST', '/onboarding', r => l.completeOnboarding(r.db, r.input), v.onboarding],
  ['GET', '/calendar', r => p.loadCalendar(r.db, r.input.month), v.monthQuery],
  ['GET', '/overview', r => p.loadOverview(r.db, r.input.month), v.monthQuery], ['GET', '/reports', r => p.loadReport(r.db, r.input), v.reportQuery], ['GET', '/summary', r => p.loadSummary(r.db, r.input.month), v.monthQuery],
  ['GET', '/accounts', r => l.listAccounts(r.db)], ['POST', '/accounts', r => l.createAccount(r.db, r.input, r.key), v.account],
  ['GET', '/accounts/:id', r => l.getAccount(r.db, r.id)], ['PUT', '/accounts/:id', r => l.updateAccount(r.db, r.id, r.input), v.accountUpdate], ['DELETE', '/accounts/:id', r => l.deleteAccount(r.db, r.id)],
  ['POST', '/accounts/:id/statements', r => l.saveStatement(r.db, r.id, r.input), v.statement], ['PUT', '/accounts/:id/statements/:childId', r => l.saveStatement(r.db, r.id, r.input, r.childId), v.statement],
  ['DELETE', '/accounts/:id/statements/:childId', r => l.deleteStatement(r.db, r.id, r.childId)],
  ['GET', '/categories', r => l.listCategories(r.db)], ['POST', '/categories', r => l.createCategory(r.db, r.input), v.category],
  ['PATCH', '/categories/:id', r => l.updateCategory(r.db, r.id, r.input), v.categoryUpdate], ['DELETE', '/categories/:id', r => l.deleteCategory(r.db, r.id)],
  ['GET', '/transactions', r => l.listTransactions(r.db, r.input), v.transactionFilters], ['GET', '/owed', r => l.loadOwed(r.db)], ['GET', '/transactions/defaults', r => l.entryDefaults(r.db)],
  ['GET', '/transactions/export.csv', r => l.exportTransactions(r.db, r.input), v.exportFilters], ['GET', '/transactions/export.xlsx', r => l.exportBook(r.db, r.input), v.exportFilters],
  ['POST', '/transactions', r => l.createTransaction(r.db, r.input, r.key), v.transaction], ['GET', '/transactions/:id', r => l.getTransaction(r.db, r.id)],
  ['PUT', '/transactions/:id', r => l.updateTransaction(r.db, r.id, r.input), v.transactionUpdate], ['DELETE', '/transactions/:id', r => l.deleteTransaction(r.db, r.id)],
  ['GET', '/transactions/:id/receipt', r => l.getReceipt(r.db, r.id)], ['PUT', '/transactions/:id/receipt', r => l.saveReceipt(r.db, r.id, r.input), z.object({ image: z.string() })], ['DELETE', '/transactions/:id/receipt', r => l.deleteReceipt(r.db, r.id)],
  ['GET', '/budgets', r => p.listBudgets(r.db, r.input.month), v.monthQuery], ['PUT', '/budgets', r => p.saveBudget(r.db, r.input), v.budget],
  ['POST', '/budgets/copy', r => p.copyBudgets(r.db, r.input.month), v.budgetCopy], ['DELETE', '/budgets/:id', r => p.deleteBudget(r.db, r.id)],
  ['GET', '/bills', r => p.loadBills(r.db)], ['POST', '/commitments', r => p.createCommitment(r.db, r.input, r.key), v.commitment],
  ['PUT', '/commitments/:id', r => p.updateCommitment(r.db, r.id, r.input), v.commitment], ['POST', '/commitments/:id/stop', r => p.stopCommitment(r.db, r.id)], ['DELETE', '/commitments/:id', r => p.deleteCommitment(r.db, r.id)],
  ['PATCH', '/occurrences/:id', r => p.updateOccurrence(r.db, r.id, r.input), v.occurrenceUpdate], ['GET', '/occurrences/:id/candidates', r => p.paymentCandidates(r.db, r.id)],
  ['POST', '/occurrences/:id/payments', r => p.payOccurrence(r.db, r.id, r.input, r.key), v.payment], ['DELETE', '/occurrences/:id/payments/:childId', r => p.unlinkPayment(r.db, r.id, r.childId)],
  ['GET', '/goals', r => p.listGoals(r.db)], ['POST', '/goals', r => p.createGoal(r.db, r.input, r.key), v.goal], ['PUT', '/goals/:id', r => p.updateGoal(r.db, r.id, r.input), v.goal],
  ['DELETE', '/goals/:id', r => p.deleteGoal(r.db, r.id)], ['POST', '/goals/:id/entries', r => p.addEntry(r.db, r.id, r.input, r.key), v.goalEntry]
].map(([method, path, handler, schema]) => ({ method, handler, schema, pattern: new RegExp(`^${path.replace('.', '\\.').replace(/:(\w+)/g, '(?<$1>[a-f\\d]{24})')}$`, 'i') }))

// db belongs to one transaction.
export async function answer(db, method, url, { body, key } = {}) {
  const { pathname, searchParams } = new URL(url, 'http://device')
  for (const route of ROUTES) {
    const match = route.method === method && route.pattern.exec(pathname)
    if (!match) continue
    const input = route.schema && parse(route.schema, method === 'GET' ? Object.fromEntries(searchParams) : body)
    return await route.handler({ db, ...match.groups, input, key }) ?? null
  }
  throw notFound('That record')
}
export const request = (database, ...args) => database.transaction(db => answer(db, ...args))
