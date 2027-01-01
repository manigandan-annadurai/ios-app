import { openGooglePay } from './kept.js'

const BLANK = { categoryId: null, toAccountId: null, merchant: '', note: '', shares: [], refundOfId: null, shareOfId: null, shareId: null }
// Opens Google Pay, with the details filled in or, for inside, with only the UPI ID copied. The entry waits on the phone until the person says how it ended, even if iOS closes this app meanwhile.
export const startPayment = ({ query, inside, upiId, key, entry }) =>
  openGooglePay({ ...(inside ? { copy: upiId } : { query }), payment: { key, upiId, entry: { ...BLANK, ...entry } } })
