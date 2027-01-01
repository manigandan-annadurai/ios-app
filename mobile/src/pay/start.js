import { openGooglePay } from './kept.js'

const BLANK = { categoryId: null, toAccountId: null, merchant: '', note: '', shares: [], refundOfId: null, shareOfId: null, shareId: null }
// Opens Google Pay. The entry waits on the phone until the person says how it ended, even if iOS closes this app meanwhile.
export const startPayment = ({ query, key, entry }) => openGooglePay({ query, payment: { key, entry: { ...BLANK, ...entry } } })
