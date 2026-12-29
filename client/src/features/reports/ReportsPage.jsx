import { keepPreviousData, useMutation } from '@tanstack/react-query'
import { ChartNoAxesColumn, Download } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '../../components/Button.jsx'
import { CategoryIcon } from '../../components/CategoryIcon.jsx'
import { Segmented } from '../../components/Field.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, Section, useMonth } from '../../components/Page.jsx'
import { Empty, Loaded } from '../../components/Status.jsx'
import { api, toQuery } from '../../lib/api.js'
import { formatMonth, formatShortMonth, monthRange } from '../../lib/dates.js'
import { shortMoney } from '../../lib/money.js'
import { useApi } from '../../lib/queries.js'
import { useMoney } from '../../lib/session.jsx'
import { Change, Insights } from '../overview/OverviewPage.jsx'
import { Tip } from '../overview/SpendingChart.jsx'

function Trend({ rows }) {
  const { money, hidden } = useMoney()
  return (
    <>
      <div className="flex gap-6 pt-4 text-sm"><span className="flex items-center gap-2"><span className="size-3 rounded-[4px] bg-brand" aria-hidden="true" />Income</span><span className="flex items-center gap-2"><span className="size-3 rounded-[4px] border-2 border-line-strong bg-sunken" aria-hidden="true" />Net spending</span></div>
      <div className="chart-bars mt-3 h-64" role="img" aria-label={`Income and net spending by month. ${rows.map(r => `${formatMonth(r.month)}: income ${money(r.incomePaise)}, spending ${money(r.netSpendingPaise)}`).join('. ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barGap={3} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="month" tickFormatter={formatShortMonth} tickLine={false} axisLine={{ stroke: 'var(--line)' }} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <YAxis width={hidden ? 12 : 52} tickLine={false} axisLine={false} tickCount={4} tickFormatter={v => hidden ? '' : shortMoney(v)} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <Tooltip isAnimationActive={false} cursor={{ fill: 'var(--sunken)', opacity: 0.6 }} content={({ active, payload }) => {
              const r = active && payload?.[0]?.payload
              return r ? <Tip title={formatMonth(r.month)} rows={[['Income', money(r.incomePaise)], ['Net spending', money(r.netSpendingPaise)], ['Cash flow', money(r.cashFlowPaise)]]} /> : null
            }} />
            <Bar dataKey="incomePaise" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            <Bar dataKey="netSpendingPaise" fill="var(--sunken)" stroke="var(--line-strong)" strokeWidth={1.5} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}
export function ReportsPage() {
  const month = useMonth()
  const [months, setMonths] = useState('6')
  const query = useApi(`/reports${toQuery({ month: month.month, months })}`, { placeholderData: keepPreviousData })
  const { from, to } = monthRange(month.month)
  const download = useMutation({ mutationFn: () => api.download(`/transactions/export.csv${toQuery({ from, to })}`) })
  return (
    <Page title="Reports" month={month} actions={<Button look="secondary" icon={Download} pending={download.isPending} onClick={() => download.mutate()}>Export month</Button>}>
      {download.isError && <p role="alert" className="mb-4 text-sm font-medium text-danger">{download.error.message}</p>}
      <Loaded query={query}>{data => {
        if (data.trend.every(r => !r.incomePaise && !r.netSpendingPaise && !r.cashFlowPaise)) return <Empty icon={ChartNoAxesColumn} title="Nothing to report yet">Reports build up from the transactions you log. There are none in the {months} months to {formatMonth(data.month)}.</Empty>
        const now = data.trend.at(-1)
        const { period } = data
        return (
          <div className={`space-y-12 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
            <dl className="grid divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">{[['Income', now.incomePaise, 'Money received. Transfers are not included.'], ['Net spending', now.netSpendingPaise, 'Expenses less refunds, including card purchases.'], ['Cash flow', now.cashFlowPaise, 'Change in cash and savings, after card repayments.']].map(([label, paise, note]) => (
              <div key={label} className="py-5 sm:px-6 sm:first:pl-0"><dt className="text-sm font-semibold text-muted">{label}</dt><dd className="mt-1"><Money paise={paise} plus={label === 'Cash flow'} className="text-[28px] leading-tight font-bold tracking-tight xl:text-[32px]" /><p className="mt-1 text-sm text-muted">{note}</p></dd></div>
            ))}</dl>
            {data.insights.length > 0 && <Section title={`What changed in ${formatMonth(data.month)}`}><div className="pt-4"><Insights items={data.insights} /></div></Section>}
            <Section title="Month by month" aside={<Segmented legend="Months shown" name="months" value={months} onChange={setMonths} options={['3', '6', '12'].map(value => ({ value, label: `${value} months` }))} />}>
              <div className="grid gap-x-10 gap-y-6 xl:grid-cols-2">
                <div className="min-w-0"><Trend rows={data.trend} /></div>
                <table className="w-full self-start text-right"><thead className="text-sm text-muted"><tr className="border-b [&>th]:py-2.5 [&>th]:font-medium"><th className="text-left">Month</th><th>Income</th><th>Spending</th><th>Cash flow</th></tr></thead>
                  <tbody>{data.trend.toReversed().map(r => <tr key={r.month} className="border-b max-sm:text-sm [&>td]:py-2.5 [&>td]:pl-2"><td className="pl-0! text-left font-semibold">{formatShortMonth(r.month)} {r.month.slice(0, 4)}</td><td><Money paise={r.incomePaise} /></td><td><Money paise={r.netSpendingPaise} /></td><td><Money paise={r.cashFlowPaise} plus /></td></tr>)}</tbody></table>
              </div>
            </Section>
            <Section title="Category comparison" aside={<span className="text-sm text-muted">Against {period.previousLabel}</span>}>
              {data.categories.length ? <table className="w-full table-fixed text-right"><thead className="text-sm text-muted"><tr className="border-b [&>th]:py-2.5 [&>th]:font-medium"><th className="w-[36%] text-left">Category</th><th>{period.live ? 'This month' : 'Month'}</th><th>Before</th><th>Change</th></tr></thead>
                <tbody>{data.categories.map(c => (
                  <tr key={c.categoryId} className="row-hover relative border-b max-sm:text-sm [&>td]:py-3 [&>td]:pl-2"><td className="pl-0! text-left"><Link to={`/transactions?types=expense,refund&categoryId=${c.categoryId}&from=${from}&to=${to}`} className="flex items-center gap-2.5 font-semibold after:absolute after:inset-0"><CategoryIcon name={c.icon} className="size-[18px] text-brand max-sm:hidden" /><span className="truncate">{c.name}</span></Link></td><td><Money paise={c.currentPaise} className="font-semibold" /></td><td className="text-muted"><Money paise={c.previousPaise} /></td><td><Change now={c.currentPaise} before={c.previousPaise} /></td></tr>
                ))}</tbody></table> : <p className="py-6 text-muted">No spending to compare.</p>}
            </Section>
          </div>
        )
      }}</Loaded>
    </Page>
  )
}
