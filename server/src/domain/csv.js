import { localParts } from './dates.js'
import { toDecimal } from './money.js'

// A leading =, +, -, @, tab or CR can run as a formula in a spreadsheet, so it is prefixed with an apostrophe.
export function csvCell(value) {
  let text = value == null ? '' : String(value)
  if (/^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
export const csvRow = cells => `${cells.map(csvCell).join(',')}\r\n`

export const TRANSACTION_HEADER = csvRow(['Date', 'Time', 'Type', 'Merchant', 'Category', 'Account', 'To account', 'Method', 'Direction', 'Amount (INR)', 'Note'])
const DIRECTION = { expense: 'Out', income: 'In', refund: 'In', transfer: 'Internal', repayment: 'Internal' }
// nameOf looks up account and category names by id.
export const transactionRow = (t, nameOf, timezone) => csvRow([
  t.localDate, localParts(new Date(t.occurredAt), timezone).time.slice(0, 5), t.type, t.merchant, nameOf(t.categoryId), nameOf(t.accountId), nameOf(t.toAccountId),
  t.method, DIRECTION[t.type], toDecimal(t.amountPaise), t.note
])
