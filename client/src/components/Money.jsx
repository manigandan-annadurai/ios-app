import { useMoney } from '../lib/session.jsx'

export function Money({ paise, plus, className = '' }) {
  const { hidden, money } = useMoney()
  if (hidden) return <span className={className} aria-label="Amount hidden">₹••••</span>
  return <span className={`whitespace-nowrap ${className}`}>{plus && paise > 0 ? '+' : ''}{money(paise)}</span>
}
const SIGN = { expense: -1, income: 1, refund: 1, payback: 1 }
// Signs and words carry the direction, colour only supports it.
export function SignedMoney({ transaction: t, className = '' }) {
  const sign = SIGN[t.type]
  return <Money paise={sign ? sign * t.amountPaise : t.amountPaise} plus={Boolean(sign)} className={`font-semibold ${sign === 1 ? 'text-brand' : sign ? '' : 'text-muted'} ${className}`} />
}
