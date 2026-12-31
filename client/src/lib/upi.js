import { isUpiId, sameUpi, upiIdsOf } from '../../../server/src/domain/upi.js'

export { isUpiId, sameUpi, upiIdsOf }
// Why an ID cannot be added to a bank, or nothing. One UPI ID always belongs to one bank.
export function upiProblem(text, ids, others) {
  if (!isUpiId(text)) return 'Enter a UPI ID such as name@okbank.'
  if (ids.some(id => sameUpi(id, text))) return 'This UPI ID is already added.'
  if (ids.length >= 10) return 'Add up to 10 UPI IDs to a bank.'
  const other = others.find(a => upiIdsOf(a).some(id => sameUpi(id, text)))
  return other && `${other.name} already uses this UPI ID. Each bank needs its own.`
}
