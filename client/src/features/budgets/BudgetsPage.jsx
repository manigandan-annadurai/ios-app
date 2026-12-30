import { keepPreviousData } from '@tanstack/react-query'
import { CircleCheck, Copy, PieChart, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'
import { Button } from '../../components/Button.jsx'
import { FormError, MoneyField, SelectField } from '../../components/Field.jsx'
import { Glyph } from '../../components/Glyph.jsx'
import { Money } from '../../components/Money.jsx'
import { Page, PageAction, Section, useMonth } from '../../components/Page.jsx'
import { Sheet } from '../../components/Sheet.jsx'
import { Badge, Empty, Loaded, Progress } from '../../components/Status.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { formatMonth, formatShortMonth, monthRange } from '../../lib/dates.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { rupees, toInput } from '../../lib/money.js'
import { useApi, useNames } from '../../lib/queries.js'
import { categoryColour } from '../../lib/tones.js'

const schema = z.object({ categoryId: z.string().min(1, 'Choose a category.'), limitPaise: rupees() })
function BudgetForm({ month, budget, categoryId, taken, onClose }) {
  const toast = useToast()
  const names = useNames()
  const form = useApiForm({
    schema, defaultValues: { categoryId: budget?.categoryId ?? categoryId ?? '', limitPaise: toInput(budget?.limitPaise) },
    save: input => api.put('/budgets', { ...input, month }), onDone: () => { toast('Budget saved'); onClose() }
  })
  const remove = useSave({ save: () => api.delete(`/budgets/${budget.id}`), onDone: () => { toast('Budget removed'); onClose() } })
  const list = names.categories.filter(c => c.kind === 'expense' && (c.id === budget?.categoryId || (!c.archived && !taken.includes(c.id))))
  return (
    <Sheet title={budget ? 'Edit budget' : 'Set a budget'} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus={budget || categoryId ? '[name=limitPaise]' : '[name=categoryId]'}
      footer={<>{budget && <Button look="danger" icon={Trash2} pending={remove.isPending} onClick={() => remove.mutate()}>Remove</Button>}<Button type="submit" className="flex-1" pending={form.pending}>Save budget</Button></>}>
      <div className="space-y-5">
        <p className="text-muted">For {formatMonth(month)}. You will see a warning at 80% and again at 100%.</p>
        <FormError form={form} />
        {remove.isError && <p role="alert" className="text-sm font-medium text-danger">{remove.error.message}</p>}
        {budget ? <p className="font-semibold">{names.category(budget.categoryId)?.name}</p> : <SelectField form={form} name="categoryId" label="Category" placeholder="Choose a category" options={list.map(c => ({ value: c.id, label: c.name }))} />}
        <MoneyField form={form} name="limitPaise" label="Monthly limit" />
      </div>
    </Sheet>
  )
}
const STATUS = { ok: { tone: 'good', text: 'On track' }, near: { tone: 'warn', text: 'Near limit' }, reached: { tone: 'bad', text: 'Limit reached' }, over: { tone: 'bad', text: 'Over budget' } }
export function BudgetsPage() {
  const month = useMonth(1)
  const toast = useToast()
  const names = useNames()
  const query = useApi(`/budgets?month=${month.month}`, { placeholderData: keepPreviousData })
  const [editing, setEditing] = useState(null)
  const copy = useSave({ save: () => api.post('/budgets/copy', { month: month.month }), onDone: () => toast('Copied limits from the month before') })
  const { from, to } = monthRange(month.month)
  const left = query.data?.items.reduce((n, b) => n + b.limitPaise - b.spentPaise, 0)
  const rowsFor = id => `/transactions?types=expense,refund&categoryId=${id}&from=${from}&to=${to}`
  return (
    <Page title="Budgets" alert={left < 0} line={query.data && (query.data.items.length ? <><Money paise={Math.abs(left)} /> {left < 0 ? 'over' : 'left'} in {formatShortMonth(month.month)}</> : 'No budgets yet')} month={month} actions={<PageAction icon={Plus} short="Set" onClick={() => setEditing({})}>Set budget</PageAction>}>
      <Loaded query={query}>{data => {
        const sum = key => data.items.reduce((n, b) => n + b[key], 0)
        const spent = sum('spentPaise')
        const limit = sum('limitPaise')
        return (
          <div className={query.isPlaceholderData ? 'opacity-60' : ''}>
            {data.items.length === 0 ? (
              <Empty icon={PieChart} title={`No budgets for ${formatMonth(month.month)}`} action={<div className="flex flex-wrap gap-3"><Button onClick={() => setEditing({})}>Set budget</Button>{data.canCopy && <Button look="secondary" icon={Copy} pending={copy.isPending} onClick={() => copy.mutate()}>Copy the month before</Button>}</div>}>Set a limit for the categories you want to keep an eye on.</Empty>
            ) : <>
              <div className="mb-8"><p className="text-sm text-muted">{spent > limit ? 'Over budget by' : 'Left across all budgets'}</p><p className={`text-[36px] leading-tight font-bold tracking-tight ${spent > limit ? 'text-danger' : ''}`}><Money paise={Math.abs(limit - spent)} /></p><p className="mt-1 text-muted"><Money paise={spent} /> spent of <Money paise={limit} /></p></div>
              <Section title="By category" aside={data.canCopy && <Button look="quiet" size="sm" icon={Copy} pending={copy.isPending} onClick={() => copy.mutate()}>Add missing from last month</Button>}>
                <ul className="stagger divide-y">{data.items.map(b => {
                  const c = names.category(b.categoryId)
                  const { tone, text } = STATUS[b.status]
                  return (
                    <li key={b.id} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2.5 py-5 md:grid-cols-[minmax(0,3fr)_minmax(0,5fr)_132px_auto]">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"><Glyph name={c?.icon} colour={categoryColour(b.categoryId, names.categories)} /><Link to={rowsFor(b.categoryId)} className="truncate font-semibold hover:underline">{c?.name}</Link><Badge tone={tone} icon={tone === 'good' ? CircleCheck : TriangleAlert}>{text}</Badge></div>
                      <div className="order-2 md:order-none"><Progress value={b.spentPaise} max={b.limitPaise} label={`${c?.name} budget used`} colour={categoryColour(b.categoryId, names.categories)} mark={80} /><p className="mt-1.5 text-sm text-muted"><Money paise={b.spentPaise} /> of <Money paise={b.limitPaise} />, {Math.floor(b.spentPaise / b.limitPaise * 100)}%</p></div>
                      <p className="order-1 text-right md:order-none"><Money paise={b.overPaise || b.remainingPaise} className={`font-semibold ${b.overPaise ? 'text-danger' : ''}`} /><span className="block text-sm text-muted">{b.overPaise ? 'over' : 'left'}</span></p>
                      <Button look="quiet" size="sm" className="order-3 justify-self-end md:order-none" aria-label={`Edit ${c?.name} budget`} onClick={() => setEditing({ budget: b })}>Edit</Button>
                    </li>
                  )
                })}</ul>
              </Section>
            </>}
            {copy.isError && <p role="alert" className="mt-3 text-sm font-medium text-danger">{copy.error.message}</p>}
            {data.unbudgeted.length > 0 && (
              <Section title="Spending without a budget" className="mt-10"><ul className="divide-y">{data.unbudgeted.map(u => {
                const c = names.category(u.categoryId)
                return <li key={u.categoryId} className="flex items-center gap-3 py-2.5"><Glyph name={c?.icon} colour={categoryColour(u.categoryId, names.categories)} /><Link to={rowsFor(u.categoryId)} className="min-w-0 flex-1 truncate font-medium hover:underline">{c?.name}</Link><Money paise={u.netPaise} className="font-semibold" />{c && !c.archived && <Button look="quiet" size="sm" aria-label={`Set a budget for ${c.name}`} onClick={() => setEditing({ categoryId: u.categoryId })}>Set limit</Button>}</li>
              })}</ul></Section>
            )}
            {editing && <BudgetForm month={month.month} {...editing} taken={data.items.map(b => b.categoryId)} onClose={() => setEditing(null)} />}
          </div>
        )
      }}</Loaded>
    </Page>
  )
}
