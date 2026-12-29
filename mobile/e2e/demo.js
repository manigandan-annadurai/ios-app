import '../tests/aliases.js'
import initSqlJs from 'sql.js'
import { addDays, addMonths, localDate, monthOf } from '../../server/src/domain/dates.js'
const { openDatabase } = await import('../src/local/database.js')
const { request } = await import('../src/local/router.js')

// Builds a fictional ledger with the app's own code and returns the database file.
export async function demoFile() {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  const script = async sql => { db.exec(sql) }
  const all = async (sql, values) => { const s = db.prepare(sql); try { s.bind(values); const rows = []; while (s.step()) rows.push(s.getAsObject()); return rows } finally { s.free() } }
  const ledger = await openDatabase({ all, script, run: async (sql, values) => { db.run(sql, values) }, begin: () => script('BEGIN'), commit: () => script('COMMIT'), rollback: () => script('ROLLBACK') })
  const call = (method, path, body) => request(ledger, method, path, { body })
  const today = localDate(new Date(), 'Asia/Kolkata')
  const day = back => addDays(today, -back)
  await call('POST', '/onboarding', { paydayDay: 31, accounts: [{ name: 'HDFC Savings', type: 'savings', openingPaise: 24500000 }, { name: 'Cash', type: 'cash', openingPaise: 650000 }], commitments: [{ name: 'Rent', kind: 'rent', amountPaise: 2200000, dayOfMonth: 5, accountIndex: 0 }] })
  const card = await call('POST', '/accounts', { name: 'Regalia Card', type: 'credit', openingPaise: -840000, creditLimitPaise: 20000000 })
  const [savings, cash] = (await call('GET', '/accounts')).filter(a => a.type !== 'credit')
  const categories = await call('GET', '/categories')
  const cat = name => categories.find(c => c.name === name).id
  const spend = [['Dining', 'Saravana Bhavan', 42000, card], ['Groceries', 'More Supermarket', 186500, card], ['Transport', 'Chennai Metro', 6000, cash], ['Shopping', 'A very long merchant name that has to be cut short', 349900, card], ['Utilities', 'TANGEDCO', 214000, savings]]
  for (let i = 0; i < 60; i++) { const [c, merchant, amountPaise, account] = spend[i % spend.length]; await call('POST', '/transactions', { type: 'expense', amountPaise: amountPaise + i * 100, date: day(i), accountId: account.id, categoryId: cat(c), merchant }) }
  await call('POST', '/transactions', { type: 'expense', amountPaise: 240000, date: day(1), accountId: savings.id, categoryId: cat('Dining'), merchant: 'Team dinner', shares: [{ name: 'Asha', amountPaise: 80000 }, { name: 'Ravi with a rather long full name', amountPaise: 80000 }] })
  await call('POST', '/transactions', { type: 'income', amountPaise: 9500000, date: day(28), accountId: savings.id, categoryId: cat('Salary'), merchant: 'Acme Software' })
  await call('POST', `/accounts/${card.id}/statements`, { statementDate: day(12), dueDate: addDays(today, 6), balancePaise: 3240000, minimumDuePaise: 162000 })
  await call('POST', '/transactions', { type: 'repayment', amountPaise: 1000000, date: day(3), accountId: savings.id, toAccountId: card.id })
  await call('POST', '/commitments', { name: 'Two-wheeler EMI', kind: 'emi', amountPaise: 465000, categoryId: cat('EMI & loans'), accountId: savings.id, dayOfMonth: 12, firstMonth: addMonths(monthOf(today), -2), intervalMonths: 1, instalments: 24 })
  for (const [name, limitPaise] of [['Dining', 200000], ['Groceries', 1500000], ['Transport', 20000]]) await call('PUT', '/budgets', { month: monthOf(today), categoryId: cat(name), limitPaise })
  const goal = await call('POST', '/goals', { name: 'Emergency fund', targetPaise: 15000000, targetDate: addDays(today, 300) })
  await call('POST', `/goals/${goal.id}/entries`, { kind: 'contribution', amountPaise: 2500000, accountId: savings.id, date: day(5) })
  return { bytes: [...db.export()], cardId: card.id }
}
