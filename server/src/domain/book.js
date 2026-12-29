import { localParts } from './dates.js'
import { sum, toDecimal } from './money.js'
import { workbook } from './xlsx.js'

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const NAMES = { expense: 'Expense', income: 'Income', refund: 'Refund', payback: 'Paid back', transfer: 'Transfer', repayment: 'Card repayment' }
const METHODS = { upi: 'UPI', card: 'Card', cash: 'Cash', bank: 'Bank transfer', other: 'Other' }
const isIn = t => ['income', 'refund', 'payback'].includes(t.type)
const isMove = t => ['transfer', 'repayment'].includes(t.type)
const own = t => t.amountPaise - (t.sharedPaise ?? 0)

// The filtered transactions, then the same ones added up by category. nameOf looks up account and category names by id.
export function transactionBook({ rows, nameOf, timezone }) {
  const paise = (test, value = t => t.amountPaise) => sum(rows.filter(test).map(value))
  const money = (title, test, value) => ({ title, width: 15, type: 'money', total: toDecimal(paise(test, value)), of: t => test(t) ? toDecimal((value ?? (x => x.amountPaise))(t)) : null })
  const text = (title, width, of) => ({ title, width, type: 'text', of })
  const columns = [
    { title: 'Date', width: 13, type: 'date', of: t => t.localDate }, text('Time', 8, t => localParts(new Date(t.occurredAt), timezone).time.slice(0, 5)), text('Type', 15, t => NAMES[t.type]),
    text('Merchant', 28, t => t.merchant), text('Category', 18, t => nameOf(t.categoryId)), text('Account', 20, t => nameOf(t.accountId)), text('To account', 20, t => nameOf(t.toAccountId)), text('Method', 14, t => isMove(t) ? '' : METHODS[t.method]),
    money('Money in (₹)', isIn), money('Money out (₹)', t => t.type === 'expense'), money('Moved (₹)', isMove), money('Your share (₹)', t => t.type === 'expense', own),
    text('Split with', 24, t => (t.shares ?? []).map(s => `${s.name} ${toDecimal(s.amountPaise)}`).join('; ')), text('Note', 40, t => t.note)
  ]
  // Spending by category is your own share less refunds, as in Reports.
  const groups = new Map()
  for (const t of rows.filter(t => ['expense', 'refund', 'income'].includes(t.type))) {
    const kind = t.type === 'income' ? 'Income' : 'Spending'
    const key = `${kind} ${t.categoryId}`
    const g = groups.get(key) ?? { kind, name: nameOf(t.categoryId) || 'No category', count: 0, paise: 0 }
    g.count++
    g.paise += t.type === 'refund' ? -t.amountPaise : own(t)
    groups.set(key, g)
  }
  const list = [...groups.values()].sort((a, b) => b.kind.localeCompare(a.kind) || b.paise - a.paise)
  const of = (kind, title) => ({ title, width: 16, type: 'money', total: toDecimal(sum(list.filter(g => g.kind === kind).map(g => g.paise))), of: g => g.kind === kind ? toDecimal(g.paise) : null })
  const byCategory = [text('Category', 26, g => g.name), { title: 'Entries', width: 10, type: 'count', total: sum(list.map(g => g.count)), of: g => g.count }, of('Spending', 'Spent (₹)'), of('Income', 'Received (₹)')]
  const sheet = (name, cols, items) => ({ name, columns: cols, rows: items.map(item => cols.map(c => c.of(item))) })
  return workbook([sheet('Transactions', columns, rows), sheet('By category', byCategory, list)])
}
