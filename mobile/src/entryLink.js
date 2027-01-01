// Links such as ledgerly://add?amount=120&note=Lunch (semippom:// in Semippom) open the Add screen part-filled. Nothing is saved until the person taps Save.
import { parseRupees, toInput } from '@app/lib/money.js'

// Takes a plain number, or the first rupee amount in a longer text such as a bank message.
function amountIn(text) {
  const found = parseRupees(text) ?? parseRupees(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text)?.[1])
  return found > 0 ? toInput(found) : ''
}
export function readEntryLink(link) {
  let url
  try { url = new URL(link) } catch { return null }
  if (!['ledgerly:', 'semippom:'].includes(url.protocol) || (url.host || url.pathname.replace(/^\/+/, '')) !== 'add') return null
  const text = (name, max) => (url.searchParams.get(name) ?? '').trim().slice(0, max)
  return { type: 'expense', method: 'upi', amountPaise: amountIn(text('amount', 1000)), merchant: text('merchant', 80), note: text('note', 500) }
}
