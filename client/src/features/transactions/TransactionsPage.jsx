import { keepPreviousData } from '@tanstack/react-query'
import { CalendarDays, ChevronLeft, ChevronRight, List, ReceiptText, Search, SearchX, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button, IconButton } from '../../components/Button.jsx'
import { ExportButton } from '../../components/ExportButton.jsx'
import { Segmented } from '../../components/Field.jsx'
import { Page, useMonth } from '../../components/Page.jsx'
import { Sheet } from '../../components/Sheet.jsx'
import { Empty, Loaded, LoadingRows } from '../../components/Status.jsx'
import { toQuery } from '../../lib/api.js'
import { formatFullDate, formatMonth, monthOf, monthRange, shiftMonth } from '../../lib/dates.js'
import { useApi, useNames } from '../../lib/queries.js'
import { useToday } from '../../lib/session.jsx'
import { CalendarView } from './CalendarView.jsx'
import { useEntry } from './EntryProvider.jsx'
import { accountOptions, METHODS, options, TYPES } from './labels.js'
import { Totals, TransactionList } from './TransactionList.jsx'

const KEYS = ['q', 'types', 'categoryId', 'accountId', 'method', 'from', 'to']
const SPENDING = 'expense,refund'
const QUICK = [['', 'All'], ['income,refund,payback', 'Money in', 'var(--in)'], ['expense', 'Spent', 'var(--out)'], ['transfer,repayment', 'Moved', 'var(--move)']]

function Filters({ filters, set, names }) {
  const today = useToday()
  const now = monthOf(today)
  const ranges = [['This month', monthRange(now)], ['Last month', monthRange(shiftMonth(now, -1))], ['Last 3 months', { from: `${shiftMonth(now, -2)}-01`, to: monthRange(now).to }]]
  const select = (key, label, all, list) => (
    <label className="block min-w-0"><span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <select className="control" value={filters[key] ?? ''} onChange={e => set({ [key]: e.target.value })}><option value="">{all}</option>{list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    </label>
  )
  const date = (key, label, limits) => <label className="block min-w-0"><span className="mb-1.5 block text-sm font-semibold">{label}</span><input type="date" className="control" value={filters[key] ?? ''} {...limits} onChange={e => set({ [key]: e.target.value })} /></label>
  return (
    <div className="space-y-5">
      {select('types', 'Type', 'All types', [{ value: SPENDING, label: 'Spending (expenses and refunds)' }, { value: QUICK[1][0], label: 'Money in' }, { value: QUICK[3][0], label: 'Moved between accounts' }, ...options(TYPES)])}
      {select('categoryId', 'Category', 'All categories', names.categories.map(c => ({ value: c.id, label: c.name })))}
      {select('accountId', 'Account', 'All accounts', accountOptions(names.accounts))}
      {select('method', 'Payment method', 'All methods', options(METHODS))}
      <fieldset><legend className="mb-2 text-sm font-semibold">Dates</legend>
        <div className="mb-3 flex flex-wrap gap-2">{ranges.map(([label, r]) => <button key={label} type="button" className="chip" aria-pressed={filters.from === r.from && filters.to === r.to} onClick={() => set(r)}>{label}</button>)}</div>
        <div className="grid grid-cols-2 gap-3">{date('from', 'From', { max: filters.to })}{date('to', 'To', { min: filters.from })}</div>
      </fieldset>
    </div>
  )
}

const VIEWS = [['list', List, 'List'], ['calendar', CalendarDays, 'Calendar']].map(([value, Icon, text]) => ({ value, label: <span className="flex items-center gap-2"><Icon className="size-[17px]" aria-hidden="true" />{text}</span> }))

export function TransactionsPage() {
  const [params, setParams] = useSearchParams()
  const names = useNames()
  const openEntry = useEntry()
  const filters = Object.fromEntries(KEYS.map(k => [k, params.get(k)]).filter(([, v]) => v))
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1)
  const [open, setOpen] = useState(false)
  const month = useMonth()
  const calendar = params.get('view') === 'calendar'
  const show = view => setParams(old => { const p = new URLSearchParams(old); view === 'calendar' ? p.set('view', view) : ['view', 'month', 'day'].forEach(k => p.delete(k)); return p }, { replace: true })
  const [text, setText] = useState(filters.q ?? '')
  const set = change => setParams(old => {
    const next = new URLSearchParams(old)
    next.delete('page')
    for (const [k, v] of Object.entries(change)) v ? next.set(k, v) : next.delete(k)
    return next
  }, { replace: true })
  const latest = useRef(set)
  latest.current = set
  useEffect(() => {
    if (text.trim() === (filters.q ?? '')) return
    const timer = setTimeout(() => latest.current({ q: text.trim() }), 300)
    return () => clearTimeout(timer)
  }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  // A link can change the search while this page stays open, so the box follows the address.
  useEffect(() => { setText(old => old.trim() === (filters.q ?? '') ? old : filters.q ?? '') }, [filters.q])
  const query = useApi(`/transactions${toQuery({ ...filters, page })}`, { placeholderData: keepPreviousData })

  const range = filters.from && filters.to ? (filters.from === filters.to ? formatFullDate(filters.from) : `${formatFullDate(filters.from)} to ${formatFullDate(filters.to)}`) : filters.from ? `From ${formatFullDate(filters.from)}` : filters.to ? `Until ${formatFullDate(filters.to)}` : null
  const chips = [
    filters.q && [`“${filters.q}”`, { q: '' }],
    filters.types && !QUICK.some(([types]) => types === filters.types) && [filters.types === SPENDING ? 'Spending' : filters.types.split(',').map(t => TYPES[t]).join(', '), { types: '' }],
    filters.categoryId && [names.category(filters.categoryId)?.name ?? 'Category', { categoryId: '' }], filters.accountId && [names.account(filters.accountId)?.name ?? 'Account', { accountId: '' }],
    filters.method && [METHODS[filters.method], { method: '' }], range && [range, { from: '', to: '' }]
  ].filter(Boolean)
  const clear = () => { setText(''); set(Object.fromEntries(KEYS.map(k => [k, '']))) }
  const goTo = (e, next) => { setParams(old => { const p = new URLSearchParams(old); p.set('page', next); return p }); e.currentTarget.closest('main').scrollIntoView() }

  return (
    <Page title="Transactions" line={calendar ? formatMonth(month.month) : query.data && `${query.data.count} ${Object.keys(filters).length ? 'found' : 'recorded'}`} titleAction={<ExportButton size="sm" filters={calendar ? monthRange(month.month) : filters} disabled={!calendar && !query.data?.count} />}>
      <div className="mb-4 max-w-md"><Segmented legend="Show transactions as" name="transactions-view" value={calendar ? 'calendar' : 'list'} onChange={show} options={VIEWS} /></div>
      {calendar ? <CalendarView month={month} /> : <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-56 md:max-w-md">
          <Search className="pointer-events-none absolute top-3 left-3.5 size-5 text-muted" aria-hidden="true" />
          <input type="search" aria-label="Search merchants, notes and categories" placeholder="Search merchant, note, category" className="control pl-11" value={text} maxLength={80} onChange={e => setText(e.target.value)} />
        </div>
        <Button look="secondary" icon={SlidersHorizontal} onClick={() => setOpen(true)}>Filters</Button>
      </div>
      <div role="group" aria-label="Show" className="mt-4 flex flex-wrap gap-2">{QUICK.map(([types, label, colour]) => <button key={label} type="button" className="chip max-[389px]:px-2.5" aria-pressed={(filters.types ?? '') === types} onClick={() => set({ types })}>{colour && <span className="size-2.5 rounded-full" style={{ background: colour }} aria-hidden="true" />}{label}</button>)}</div>
      {chips.length > 0 && (
        <ul aria-label="Active filters" className="mt-4 flex flex-wrap items-center gap-2">
          {chips.map(([label, change]) => (
            <li key={label}><button type="button" className="chip bg-brand-soft! text-brand" aria-label={`Remove filter ${label}`} onClick={() => { if ('q' in change) setText(''); set(change) }}>{label}<X className="size-4" aria-hidden="true" /></button></li>
          ))}
          <li><Button look="quiet" size="sm" onClick={clear}>Clear all</Button></li>
        </ul>
      )}
      <div className="mt-6">
        <Loaded query={query} skeleton={<LoadingRows rows={8} />}>{data => data.count === 0 ? (
          chips.length || filters.types
            ? <Empty icon={SearchX} title="Nothing matches these filters" action={<Button look="secondary" onClick={clear}>Clear filters</Button>}>Remove a filter or widen the dates.</Empty>
            : <Empty icon={ReceiptText} title="No transactions yet" action={<Button onClick={() => openEntry()}>Add your first transaction</Button>}>Log an expense, a salary credit or a transfer and it will appear here.</Empty>
        ) : (
          <div className={query.isPlaceholderData ? 'opacity-60' : ''}>
            <Totals data={data} />
            <div className="mt-2"><TransactionList items={data.items} showYear before={page > 1} after={page < data.pages} /></div>
            {data.pages > 1 && (
              <nav aria-label="Pages" className="mt-6 flex items-center justify-end gap-2">
                <IconButton look="secondary" label="Newer transactions" icon={ChevronLeft} disabled={page <= 1} onClick={e => goTo(e, page - 1)} />
                <span className="px-2 text-sm font-semibold">Page {Math.min(page, data.pages)} of {data.pages}</span>
                <IconButton look="secondary" label="Older transactions" icon={ChevronRight} disabled={page >= data.pages} onClick={e => goTo(e, page + 1)} />
              </nav>
            )}
          </div>
        )}</Loaded>
      </div>
      </>}
      {open && (
        <Sheet title="Filters" onClose={() => setOpen(false)} footer={<><Button look="secondary" onClick={clear}>Clear all</Button><Button className="flex-1" onClick={() => setOpen(false)}>Show {query.data?.count ?? ''} results</Button></>}>
          <Filters filters={filters} set={set} names={names} />
        </Sheet>
      )}
    </Page>
  )
}
