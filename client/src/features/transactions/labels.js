export const TYPES = { expense: 'Expense', income: 'Income', transfer: 'Transfer', repayment: 'Card repayment', refund: 'Refund', payback: 'Paid back' }
export const METHODS = { upi: 'UPI', card: 'Card', cash: 'Cash', bank: 'Bank transfer', other: 'Other' }
export const options = map => Object.entries(map).map(([value, label]) => ({ value, label }))
export const accountOptions = accounts => accounts.map(a => ({ value: a.id, label: a.name + (a.archived ? ' (archived)' : '') }))
export function describe(t, names) {
  if (t.type === 'transfer') return { title: 'Transfer', sub: `${names.account(t.accountId)?.name ?? ''} to ${names.account(t.toAccountId)?.name ?? ''}` }
  if (t.type === 'repayment') return { title: `${names.account(t.toAccountId)?.name ?? 'Card'} repayment`, sub: `From ${names.account(t.accountId)?.name ?? ''}` }
  if (t.type === 'payback') return { title: `${t.merchant} paid you back`, sub: TYPES.payback }
  const category = names.category(t.categoryId)?.name ?? ''
  return { title: t.merchant || category || TYPES[t.type], sub: t.type === 'refund' ? `Refund, ${category}` : category }
}
