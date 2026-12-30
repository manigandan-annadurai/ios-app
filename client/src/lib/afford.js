// What a purchase paid now from cash or savings would do to a position. The daily amount follows the same rule as
// dailyAllowance on the server: whole rupees, rounded down, over the days after today.
export function afford(position, pricePaise) {
  const { availablePaise, liquidPaise, daily } = position
  const leftPaise = availablePaise - pricePaise
  if (leftPaise >= 0) {
    const days = daily.daysLeft - 1
    return { fits: true, leftPaise, tomorrowPaise: days > 0 ? Math.floor(leftPaise / days / 100) * 100 : null }
  }
  // Why not: more than there is, already short without it, or it would take money that is set aside.
  return { fits: false, shortPaise: -leftPaise, reason: pricePaise > liquidPaise ? 'cash' : availablePaise < 0 ? 'already' : 'reserved' }
}
