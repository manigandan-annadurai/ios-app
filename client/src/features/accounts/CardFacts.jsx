import { CircleAlert, CircleCheck } from 'lucide-react'
import { Money } from '../../components/Money.jsx'
import { Badge, Progress } from '../../components/Status.jsx'
import { dueText, formatDate } from '../../lib/dates.js'
import { useMoney, useToday } from '../../lib/session.jsx'

export const Fact = ({ label, children }) => <div><dt className="text-sm text-muted">{label}</dt><dd className="mt-0.5 font-semibold">{children}</dd></div>
export function CreditUse({ account: a }) {
  const { money } = useMoney()
  const share = Math.round(Math.max(0, a.outstandingPaise) / a.creditLimitPaise * 100)
  return (
    <div className="max-w-md">
      <Progress value={Math.max(0, a.outstandingPaise)} max={a.creditLimitPaise} label={`${a.name} credit used`} tone={share > 100 ? 'bad' : share >= 80 ? 'warn' : 'good'} />
      <p className="mt-2 text-sm text-muted">{share}% of the {money(a.creditLimitPaise)} limit used. {a.availableCreditPaise < 0 ? `${money(-a.availableCreditPaise)} over the limit.` : `${money(a.availableCreditPaise)} left.`}</p>
    </div>
  )
}
export function StatementFacts({ statement: s }) {
  const today = useToday()
  const late = s.remainingPaise > 0 && s.dueDate < today
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
      <Fact label={`Statement of ${formatDate(s.statementDate)}`}><Money paise={s.balancePaise} /></Fact>
      <Fact label="Repaid since"><Money paise={s.repaidPaise} /></Fact>
      <Fact label="Still due"><Money paise={s.remainingPaise} /></Fact>
      <Fact label="Minimum due"><Money paise={s.minimumDuePaise} />{s.minimumDuePaise > 0 && s.minimumRemainingPaise === 0 && <span className="font-normal text-muted">, met</span>}</Fact>
      <Fact label="Due date">{formatDate(s.dueDate)}</Fact>
      <Fact label="Status">{s.remainingPaise === 0 ? <Badge tone="good" icon={CircleCheck}>Paid in full</Badge> : late ? <Badge tone="bad" icon={CircleAlert}>{dueText(s.dueDate, today)}</Badge> : dueText(s.dueDate, today)}</Fact>
    </dl>
  )
}
