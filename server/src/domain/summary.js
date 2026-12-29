import { addMonths, daysInMonth } from './dates.js'

// One finished month beside the month before it. trend is [the month before, this month] from monthlyTotals.
export function describeMonth({ month, trend: [before, now], comparison, count, biggest, budgets }) {
  const flow = r => ({ incomePaise: r.incomePaise, spentPaise: r.netSpendingPaise, keptPaise: r.incomePaise - r.netSpendingPaise })
  const spent = comparison.categories.filter(c => c.currentPaise > 0)
  const top = spent.slice(0, 5)
  return {
    month, ...flow(now), count, perDayPaise: Math.round(Math.max(0, now.netSpendingPaise) / daysInMonth(month)),
    previous: { month: addMonths(month, -1), recorded: comparison.period.hasPrevious || before.incomePaise > 0, ...flow(before) },
    categories: top, otherPaise: spent.slice(5).reduce((n, c) => n + c.currentPaise, 0), otherCount: spent.length - top.length,
    biggest, budgets: { total: budgets.length, kept: budgets.filter(b => b.status !== 'over').length }
  }
}
