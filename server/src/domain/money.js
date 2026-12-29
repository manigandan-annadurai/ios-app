export const MAX_AMOUNT = 1_000_000_000_000 // ₹1,000 crore in paise

export function assertSafe(n) {
  if (!Number.isSafeInteger(n)) throw new RangeError('Amount is outside the safe integer range')
  return n
}
export const sum = values => values.reduce((total, n) => assertSafe(total + n), 0)

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const formatInr = paise => inr.format(paise / 100)

// Exact decimal text with no floating point involved.
export function toDecimal(paise) {
  const abs = Math.abs(paise)
  return `${paise < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}
