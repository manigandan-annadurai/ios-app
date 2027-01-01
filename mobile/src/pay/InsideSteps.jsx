import { Copy } from 'lucide-react'
import { useMoney } from '@app/lib/session.jsx'

// Google Pay may refuse a payment that another app fills in. Here nothing is handed over: the UPI ID is copied, and the person pays in Google Pay as usual.
export function InsideSteps({ upiId, amountPaise, to, from, transfer }) {
  const { money } = useMoney()
  const steps = [
    transfer ? 'Choose Self transfer there, or paste the UPI ID where you search for who to pay.' : 'Scan the same code there, or paste the UPI ID where you search for who to pay.',
    <>Enter <b>{money(amountPaise)}</b> and pay from <b>{from}</b>.</>,
    'Come back here and say how it went.'
  ]
  return (
    <div>
      <p className="text-[28px] leading-tight font-bold tracking-tight">{money(amountPaise)}</p>
      <p className="mt-0.5 break-words text-muted">to {to}</p>
      <div className="mt-4 flex items-center gap-3 rounded-card bg-sunken px-3.5 py-3">
        <Copy className="size-5 shrink-0 text-brand" aria-hidden="true" />
        <p className="min-w-0"><span className="block text-sm text-muted">Copied when Google Pay opens</span><span className="block font-semibold break-all">{upiId}</span></p>
      </div>
      <ol className="mt-5 divide-y border-y">{steps.map((s, i) => <li key={i} className="flex gap-3 py-3"><span className="w-3.5 shrink-0 font-bold text-brand" aria-hidden="true">{i + 1}</span><span className="min-w-0 break-words">{s}</span></li>)}</ol>
    </div>
  )
}
