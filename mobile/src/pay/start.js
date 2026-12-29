import { Ledgerly } from '../device/bridge.js'

const BLANK = { categoryId: null, toAccountId: null, merchant: '', note: '', shares: [], refundOfId: null, shareOfId: null, shareId: null }
// Opens Google Pay. The entry waits on the phone until the person says how it ended, even if iOS closes this app meanwhile.
export const startPayment = ({ query, key, entry }) => Ledgerly.pay({ query, payment: JSON.stringify({ key, entry: { ...BLANK, ...entry } }) })
