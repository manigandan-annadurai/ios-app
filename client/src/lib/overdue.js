// Late dates of the same bill belong together, so a rent missed three times reads as one problem with three dates.
export function groupLate(obligations) {
  const groups = Object.groupBy(obligations.filter(o => o.overdue), o => o.commitmentId ?? `${o.kind} ${o.accountId}`)
  return Object.entries(groups).map(([key, items]) => ({ key, items, name: items[0].name, remainingPaise: owed(items) })) // oldest first, as given
}
// A bill charged to a card is already part of that card's statement.
export const owed = rows => rows.filter(o => !o.viaCard).reduce((n, o) => n + o.remainingPaise, 0)
