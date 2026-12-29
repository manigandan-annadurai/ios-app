import { Check } from 'lucide-react'
import { Money } from './Money.jsx'

// The goal's target is a total, not money that came in, so it gets no sign.
const SIGN = { in: '+', out: '−', move: '' }
const DOTS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--in']
// A tick in the colour of the money just saved. It never blocks a tap, and the sentence is what gets read aloud.
export function SavedMoment({ text, stay, moment: { tone, title, amountPaise, burst } }) {
  return (
    <div data-tone={tone} style={{ '--stay': `${stay - 200}ms` }} className="moment fixed inset-0 m-auto flex h-fit w-60 flex-col items-center overflow-hidden rounded-[20px] bg-tone-soft px-4 pt-9 pb-6 text-center shadow-float">
      <span className="sr-only">{text}</span>
      <span className="relative grid size-[72px] place-items-center" aria-hidden="true">
        <span className="ripple absolute inset-0 rounded-full border-2 border-tone" /><span className="ripple absolute inset-0 rounded-full border-2 border-tone" />
        {burst && Array.from({ length: 12 }, (_, i) => <span key={i} className="burst absolute inset-0 m-auto size-2.5 rounded-full" style={{ '--turn': `${i * 30}deg`, background: `var(${DOTS[i % DOTS.length]})` }} />)}
        <span className="pop relative grid size-full place-items-center rounded-full bg-tone text-on-tone"><Check className="size-10" strokeWidth={3} /></span>
      </span>
      <span className="mt-5 text-[26px] leading-tight font-bold tracking-tight text-tone" aria-hidden="true">{burst ? '' : SIGN[tone]}<Money paise={amountPaise} /></span>
      <span className="mt-0.5 font-semibold" aria-hidden="true">{title}</span>
    </div>
  )
}
