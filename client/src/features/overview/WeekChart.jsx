import { useNavigate } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDay } from '../../lib/dates.js'
import { shortMoney } from '../../lib/money.js'
import { useMoney } from '../../lib/session.jsx'
import { Tip } from './SpendingChart.jsx'

const weekday = date => formatDay(date).slice(0, 3)
// This week day by day, beside the same days last week. A day opens its transactions.
export function WeekChart({ days }) {
  const navigate = useNavigate()
  const { money, hidden } = useMoney()
  if (!days.some(d => d.spentPaise || d.previousPaise)) return null
  const open = d => d && d.spentPaise !== null && navigate(`/transactions?types=expense,refund&from=${d.date}&to=${d.date}`)
  return (
    <figure className="pt-4">
      <figcaption className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className="flex items-center gap-2"><span className="size-3 rounded-[4px] bg-brand" aria-hidden="true" />This week</span>
        <span className="flex items-center gap-2 text-muted"><span className="size-3 rounded-[4px] border-2 border-line-strong bg-sunken" aria-hidden="true" />Last week</span>
      </figcaption>
      <div className="chart-bars mt-3 h-48 cursor-pointer" data-testid="week-chart" role="img" aria-label={`Spending by day. ${days.map(d => `${weekday(d.date)}: ${d.spentPaise === null ? 'not here yet' : money(d.spentPaise)}, last week ${money(d.previousPaise)}`).join('. ')}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barGap={2} accessibilityLayer={false} onClick={s => open(days[Number(s?.activeTooltipIndex ?? -1)])}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" interval={0} tickFormatter={weekday} tickLine={false} axisLine={{ stroke: 'var(--line)' }} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <YAxis width={hidden ? 12 : 52} tickLine={false} axisLine={false} tickCount={4} tickFormatter={v => hidden ? '' : shortMoney(v)} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <Tooltip isAnimationActive={false} cursor={{ fill: 'var(--sunken)', opacity: 0.6 }} content={({ active, payload }) => {
              const d = active && payload?.[0]?.payload
              return d ? <Tip title={formatDay(d.date)} rows={[d.spentPaise !== null && ['This week', money(d.spentPaise)], ['Last week', money(d.previousPaise)]].filter(Boolean)} /> : null
            }} />
            <Bar dataKey="previousPaise" fill="var(--sunken)" stroke="var(--line-strong)" strokeWidth={1.5} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
            <Bar dataKey="spentPaise" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
