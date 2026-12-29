import { z } from 'zod'

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
// Whole rupees drop the decimals. Anything else shows both digits, so ₹120.50 never reads as ₹120.5.
export function formatMoney(paise) {
  const text = paise % 100 === 0 ? whole.format(Math.abs(paise) / 100) : inr.format(Math.abs(paise) / 100).replace(/\.(\d)$/, '.$10')
  return paise < 0 ? `−${text}` : text
}
export function shortMoney(paise) {
  const rupees = Math.abs(paise) / 100
  const cut = (n, unit) => `${paise < 0 ? '−' : ''}₹${Number(n.toFixed(1))}${unit}`
  return rupees >= 1e7 ? cut(rupees / 1e7, 'Cr') : rupees >= 1e5 ? cut(rupees / 1e5, 'L') : rupees >= 1e3 ? cut(rupees / 1e3, 'k') : cut(rupees, '')
}
// Works on the text itself, so paise are exact.
export function parseRupees(text) {
  const clean = String(text ?? '').replace(/[₹,\s]/g, '').replace('−', '-')
  const match = /^(-?)(\d*)(?:\.(\d{0,2}))?$/.exec(clean)
  if (!match || !/\d/.test(clean)) return null
  const paise = Number(match[2] || 0) * 100 + Number((match[3] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(paise) ? (match[1] && paise ? -paise : paise) : null
}
export const formatDecimal = paise => (paise / 100).toFixed(2)
export const toInput = paise => paise == null ? '' : paise % 100 === 0 ? String(paise / 100) : formatDecimal(paise)

const LIMIT = 1_000_000_000_000
export const rupees = ({ min = 1, optional = false, message = 'Enter an amount.' } = {}) => z.string().transform((text, ctx) => {
  if (!text.trim()) {
    if (optional) return null
    ctx.addIssue({ code: 'custom', message }); return z.NEVER
  }
  const paise = parseRupees(text)
  const problem = paise === null ? 'Use numbers with at most two decimals.' : paise < min ? (min > 0 ? 'Enter an amount above ₹0.' : 'The amount cannot be negative.') : paise > LIMIT ? 'That amount is too large.' : null
  if (problem) { ctx.addIssue({ code: 'custom', message: problem }); return z.NEVER }
  return paise
})
