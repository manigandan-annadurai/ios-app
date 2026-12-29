import { useNavigate } from 'react-router'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDate, monthRange } from '../../lib/dates.js'
import { shortMoney } from '../../lib/money.js'
import { useMoney } from '../../lib/session.jsx'

export const Tip = ({ title, rows }) => (
  <div className="rounded-card border bg-surface px-3.5 py-2.5 text-sm shadow-float"><p className="font-semibold">{title}</p>
    <dl className="mt-1 space-y-0.5">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-5"><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl></div>
)
export function SpendingChart({ data }) {
  const navigate = useNavigate()
  const { money, hidden } = useMoney()
  const { series, period, totals, month } = data
  const names = { now: period.live ? 'This month' : 'Selected month', before: period.live ? 'Last month' : 'Month before' }
  // The line is a running total, so the matching rows run from the 1st to the chosen day.
  const open = row => row && row.currentPaise !== null && navigate(`/transactions?types=expense,refund&from=${monthRange(month).from}&to=${row.date}`)
  const summary = `Cumulative net spending reached ${money(totals.currentPaise)} by ${formatDate(period.to)}, against ${money(totals.previousPaise)} in ${period.previousLabel}.`
  return (
    <figure className="pt-4">
      <figcaption className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-brand" aria-hidden="true" />{names.now} <strong>{money(totals.currentPaise)}</strong></span>
        <span className="flex items-center gap-2 text-muted"><span className="w-5 border-t-2 border-dashed border-line-strong" aria-hidden="true" />{names.before}, {period.live ? 'same days' : 'in full'} <strong>{money(totals.previousPaise)}</strong></span>
      </figcaption>
      <div className="chart-line mt-4 h-64 cursor-pointer md:h-72" role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false} onClick={s => open(series[Number(s?.activeTooltipIndex ?? -1)])}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="day" tickLine={false} axisLine={{ stroke: 'var(--line)' }} ticks={[1, 8, 15, 22, series.length]} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <YAxis width={hidden ? 12 : 52} tickLine={false} axisLine={false} tickCount={4} tickFormatter={v => hidden ? '' : shortMoney(v)} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <Tooltip isAnimationActive={false} cursor={{ stroke: 'var(--line-strong)' }} content={({ active, payload }) => {
              const row = active && payload?.[0]?.payload
              return row ? <Tip title={`1 to ${formatDate(row.date)}`} rows={[row.currentPaise !== null && [names.now, money(row.currentPaise)], row.previousPaise !== null && [names.before, money(row.previousPaise)]].filter(Boolean)} /> : null
            }} />
            <Line dataKey="previousPaise" type="linear" stroke="var(--line-strong)" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
            <Line dataKey="currentPaise" type="linear" stroke="var(--brand)" strokeWidth={2.5} dot={period.days === 1 ? { r: 4, fill: 'var(--brand)' } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-9 items-center font-semibold text-brand">View as a table</summary>
        <div tabIndex={0} role="region" aria-label="Cumulative spending by day" className="mt-2 max-h-64 overflow-auto rounded-card border">
          <table className="w-full text-right"><thead className="sticky top-0 bg-sunken"><tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-semibold"><th className="text-left">Up to</th><th>{names.now}</th><th>{names.before}</th></tr></thead>
            <tbody>{series.filter(r => r.currentPaise !== null || r.previousPaise !== null).map(r => (
              <tr key={r.day} className="border-t [&>td]:px-3 [&>td]:py-1.5"><td className="text-left">{r.currentPaise === null ? `Day ${r.day}` : <button type="button" className="link" onClick={() => open(r)}>{formatDate(r.date)}</button>}</td><td>{r.currentPaise === null ? 'None' : money(r.currentPaise)}</td><td>{r.previousPaise === null ? 'None' : money(r.previousPaise)}</td></tr>
            ))}</tbody></table>
        </div>
      </details>
    </figure>
  )
}
