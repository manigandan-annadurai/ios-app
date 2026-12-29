import { assertSafe, sum } from './money.js'

export const LIQUID = ['cash', 'savings']
export const isLiquid = account => LIQUID.includes(account.type)

// Account effects of one event. Positive raises the account's value, so spending on a card is negative.
export function effectsFor({ type, amountPaise, accountId, toAccountId }) {
  assertSafe(amountPaise)
  switch (type) {
    case 'expense': return [{ accountId, deltaPaise: -amountPaise }]
    case 'income':
    case 'refund':
    case 'payback': return [{ accountId, deltaPaise: amountPaise }]
    case 'transfer':
    case 'repayment': return [{ accountId, deltaPaise: -amountPaise }, { accountId: toAccountId, deltaPaise: amountPaise }]
    default: throw new Error(`Unknown transaction type ${type}`)
  }
}

// Money other people owe for a shared expense is not your spending.
export const spendingOf = t => t.type === 'expense' ? t.amountPaise - (t.sharedPaise ?? 0) : t.type === 'refund' ? -t.amountPaise : 0
export const netSpending = transactions => sum(transactions.map(spendingOf))

// Credit cards open with money owed, which is a negative balance.
export const openingBalance = account => account.type === 'credit' ? -account.openingPaise : account.openingPaise
export function balanceOf(account, transactions) {
  const id = String(account._id ?? account.id)
  return sum([openingBalance(account), ...transactions.flatMap(t => t.effects).filter(e => String(e.accountId) === id).map(e => e.deltaPaise)])
}

export const statementRemaining = (statement, repaidPaise) => Math.max(0, statement.balancePaise - repaidPaise)

/**
 * obligations: [{ kind: 'commitment' | 'statement', dueDate, remainingPaise, viaCard }]
 * viaCard marks commitments charged to a card. They reach cash through its statement, so they are counted there only.
 */
export function availability({ liquidPaise, reservedPaise, obligations, payday }) {
  if (!payday) return { status: 'needs_payday', liquidPaise, reservedPaise, availablePaise: null }
  const due = obligations.filter(o => o.remainingPaise > 0 && !o.viaCard && o.dueDate < payday)
  const of = kind => sum(due.filter(o => o.kind === kind).map(o => o.remainingPaise))
  const commitmentsPaise = of('commitment')
  const statementsPaise = of('statement')
  return {
    status: 'ready', payday, liquidPaise, reservedPaise, commitmentsPaise, statementsPaise,
    availablePaise: assertSafe(liquidPaise - reservedPaise - commitmentsPaise - statementsPaise)
  }
}

// 0 - n rather than -n, which would turn an empty card into negative zero.
export const outstandingOf = balancePaise => 0 - balancePaise
