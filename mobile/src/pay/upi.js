// Reads the text of a UPI QR code, such as upi://pay?pa=shop@bank&pn=Shop. Nothing is paid here: Google Pay does that.
import { formatDecimal, parseRupees } from '@app/lib/money.js'
import { isUpiId } from '@domain/upi.js'

const NOT_UPI = 'This is not a UPI payment code. Look for the UPI mark next to the code.'
const UNSAFE = 'This UPI code is damaged or unusual, so it was not opened. Try scanning it in Google Pay.'
const decode = text => { try { return decodeURIComponent(text) } catch { return null } }
// Drops characters that could hide or reorder part of a name on screen.
const readable = text => text.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80)

export function readUpiCode(text) {
  const match = /^upi:\/\/([a-z]+)\/?\?([^#]*)/i.exec(String(text).trim())
  if (!match || text.length > 2000) return { problem: NOT_UPI }
  if (match[1].toLowerCase() !== 'pay') return { problem: 'This code sets up an automatic payment. Scan it in Google Pay instead.' }
  const values = {}
  const kept = []
  for (const part of match[2].split('&').filter(Boolean)) {
    const [, rawKey, raw] = /^([^=]*)=?(.*)$/s.exec(part)
    const key = decode(rawKey)?.toLowerCase()
    const value = decode(raw)
    // A repeated value could show one payee here and pay another.
    if (!key || value === null || key in values) return { problem: UNSAFE }
    values[key] = value
    // The code's own text is passed on as it is. Only characters a link cannot hold are encoded.
    if (key !== 'am' || (value && parseRupees(value) !== 0)) kept.push(part.replace(/[^\w\-.~!$'()*+,;=:@/?%]/gu, encodeURIComponent))
  }
  if (!isUpiId(values.pa ?? '')) return { problem: UNSAFE }
  if (values.cu && values.cu.toUpperCase() !== 'INR') return { problem: 'This code is not in rupees. Scan it in Google Pay instead.' }
  const amountPaise = values.am ? parseRupees(values.am) : 0
  if (amountPaise === null || amountPaise < 0) return { problem: UNSAFE }
  return { payee: { upiId: values.pa, name: readable((values.pn ?? '').replaceAll('+', ' ')), amountPaise: amountPaise || null, query: kept.join('&'), hasCurrency: Boolean(values.cu) } }
}
// What Google Pay receives. An amount set by the code is never changed.
export const payQuery = (payee, amountPaise) => [payee.query, !payee.amountPaise && `am=${formatDecimal(amountPaise)}`, !payee.hasCurrency && 'cu=INR'].filter(Boolean).join('&')
// Moving money between your own banks is an ordinary payment to your own UPI ID. Google Pay has no public link to its self transfer screen.
export const selfTransferQuery = ({ upiId, name, amountPaise }) => `pa=${upiId}&pn=${encodeURIComponent(name)}&tn=${encodeURIComponent('Self transfer')}&am=${formatDecimal(amountPaise)}&cu=INR`
