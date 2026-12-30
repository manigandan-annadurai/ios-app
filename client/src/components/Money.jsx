import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import { useMoney } from '../lib/session.jsx'
import { toneOf } from '../lib/tones.js'

export function Money({ paise, plus, className = '' }) {
  const { hidden, money } = useMoney()
  if (hidden) return <span className={className} aria-label="Amount hidden"><span className="amount">₹••••</span></span>
  return <span className={`whitespace-nowrap ${className}`}><span className="amount">{plus && paise > 0 ? '+' : ''}{money(paise)}</span></span>
}
const SIGN = { expense: -1, income: 1, refund: 1, payback: 1 }
const LOOK = { in: ['text-in', ArrowDownLeft], out: ['text-out', ArrowUpRight], move: ['text-move', ArrowLeftRight] }
// Signs and arrows carry the direction, colour only supports it.
export function SignedMoney({ transaction: t, className = '' }) {
  const sign = SIGN[t.type]
  const [colour, Arrow] = LOOK[toneOf(t.type)]
  return <span className={`inline-flex items-center gap-1 font-semibold ${colour} ${className}`}><Arrow className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" /><Money paise={sign ? sign * t.amountPaise : t.amountPaise} plus={Boolean(sign)} /></span>
}
