import { CircleAlert, CircleCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button.jsx'
import { Money } from '../../components/Money.jsx'
import { Sheet } from '../../components/Sheet.jsx'
import { afford } from '../../lib/afford.js'
import { daysBetween, formatDay } from '../../lib/dates.js'
import { rupees } from '../../lib/money.js'
import { AmountField } from '../transactions/AmountField.jsx'

const price = rupees()
const Row = ({ label, strong, className = '', children }) => <div className={`flex justify-between gap-4 border-t py-2.5 ${strong ? 'font-bold' : ''}`}><dt className={strong ? '' : 'text-muted'}>{label}</dt><dd className={`font-bold ${className}`}>{children}</dd></div>

function Why({ p, answer }) {
  const kept = [p.commitmentsPaise + p.statementsPaise > 0 && 'bills', p.reservedPaise > 0 && 'goals'].filter(Boolean).join(' and ')
  if (answer.fits) return kept ? `Your ${kept} stay set aside.` : 'No bills or goals need this money before payday.'
  if (answer.reason === 'cash') return <>It is more than the <Money paise={p.liquidPaise} /> you have in cash and savings.</>
  if (answer.reason === 'already') return <>What you have is already needed for {kept}.</>
  return <>It would use <Money paise={answer.shortPaise} /> that is set aside for {kept}.</>
}
// Answers from what is known now. Nothing is saved, and salary that has not arrived is not counted.
export function AffordSheet({ position: p, onClose, onBuy, onSave }) {
  const form = useForm({ defaultValues: { amountPaise: '' } })
  const text = form.watch('amountPaise')
  const { data: paise, error } = price.safeParse(text)
  const typed = /[1-9]/.test(text) || (text.trim() && !/^[\d.]+$/.test(text.trim()))
  const answer = paise ? afford(p, paise) : null
  const days = daysBetween(p.today, p.payday)
  const Icon = answer?.fits ? CircleCheck : CircleAlert
  return (
    <Sheet title="Can I afford this?" onClose={onClose} initialFocus="[name=amountPaise]" footer={answer && (answer.fits ? <Button className="flex-1" onClick={() => onBuy(paise)}>Add as expense</Button> : <Button className="flex-1" onClick={() => onSave(paise)}>Save up as a goal</Button>)}>
      <AmountField form={{ ...form, errors: typed && error ? { amountPaise: error.issues[0] } : {} }} id="afford-price" label="Price" tone="plain" keypad />
      <div className="mt-5" data-testid="afford">
        <div aria-live="polite">{!answer ? <p className="mb-3 text-muted">See if a price fits before payday on {formatDay(p.payday)}.</p> : (
          <div className="mb-3 flex gap-2.5"><Icon className={`mt-0.5 size-6 shrink-0 ${answer.fits ? 'text-in' : 'text-danger'}`} aria-hidden="true" />
            <div><p className={`text-xl leading-snug font-bold tracking-tight ${answer.fits ? 'text-in' : 'text-danger'}`}>{answer.fits ? 'Yes, it fits' : 'Not before payday'}</p>
              <p className="mt-0.5 text-sm text-muted"><Why p={p} answer={answer} />{!answer.fits && ` Payday is ${formatDay(p.payday)}, ${days === 1 ? 'tomorrow' : `in ${days} days`}.`}</p></div></div>
        )}</div>
        <dl>
          <Row label="Free until payday now"><Money paise={p.availablePaise} /></Row>
          {answer?.fits && <><Row label="After buying it" strong><Money paise={answer.leftPaise} /></Row>{answer.tomorrowPaise !== null && <Row label="Safe to spend from tomorrow" strong><Money paise={answer.tomorrowPaise} /> a day</Row>}</>}
          {answer && !answer.fits && <><Row label="Price"><Money paise={paise} /></Row><Row label="Short by" strong className="text-danger"><Money paise={answer.shortPaise} /></Row></>}
        </dl>
        {answer?.fits && <p className="text-sm text-muted">{answer.tomorrowPaise === null ? 'Payday is tomorrow.' : <>It is <Money paise={p.daily.dayPaise} /> a day today.</>} This counts on paying now from cash or savings.</p>}
      </div>
    </Sheet>
  )
}
