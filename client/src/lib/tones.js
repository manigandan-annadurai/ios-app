// Which way money goes: in, out, or between your own accounts. The colours are set in index.css.
const TONES = { income: 'in', refund: 'in', payback: 'in', expense: 'out', transfer: 'move', repayment: 'move' }
export const toneOf = type => TONES[type]

export const SLOTS = 5
export const slotOf = (id, categories) => Math.max(0, categories.findIndex(c => c.id === id)) % SLOTS
// Spending categories keep one colour each. Income is always green.
export function categoryColour(id, categories) {
  const category = categories.find(c => c.id === id)
  if (!category) return 'var(--muted)'
  return category.kind === 'income' ? 'var(--in)' : `var(--chart-${slotOf(id, categories) + 1})`
}
