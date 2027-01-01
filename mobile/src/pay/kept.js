// The payment that waits for an answer. MG Wallet keeps it with the phone's own settings; Semippom has its own version in online/src/device/kept.js.
import { Ledgerly } from '../device/bridge.js'
import { useDevice } from '../device/useDevice.js'
export { isPaying } from '../device/useDevice.js'

export const usePayment = () => useDevice()?.payment
/** Keeps the payment first and then opens Google Pay, because the phone may close this app meanwhile. */
export const openGooglePay = ({ query, copy, payment }) => Ledgerly.pay({ query, copy, payment: JSON.stringify(payment) })
export const forgetPayment = () => Ledgerly.clearPayment()
