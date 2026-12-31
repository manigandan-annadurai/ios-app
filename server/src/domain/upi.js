export const isUpiId = text => /^[a-z0-9._-]{2,255}@[a-z][a-z0-9.-]{1,63}$/i.test(text)
export const sameUpi = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase()
// The main one comes first. It receives transfers from your other banks.
export const upiIdsOf = account => [account.upiId, ...account.otherUpiIds ?? []].filter(Boolean)
// Only an expense paid by UPI has one, and it cannot outlive a change of account.
export function paidWithUpi(input, existing) {
  if (input.type !== 'expense' || input.method !== 'upi') return null
  if (input.upiId !== undefined) return input.upiId
  return existing && String(existing.accountId) === input.accountId ? existing.upiId ?? null : null
}
