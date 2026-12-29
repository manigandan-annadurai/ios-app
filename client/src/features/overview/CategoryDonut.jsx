import { useState } from 'react'
import { useMoney } from '../../lib/session.jsx'

const SLOTS = 5
const OTHER = 'var(--line-strong)'
// A category keeps its colour while its place in the full list is free, so colours do not follow the ranking.
export function colourSlices(rows, all) {
  const taken = new Set()
  return rows.map((row, i) => {
    if (i >= SLOTS) return { ...row, colour: OTHER }
    let slot = Math.max(0, all.findIndex(c => c.id === row.categoryId)) % SLOTS
    while (taken.has(slot)) slot = (slot + 1) % SLOTS
    taken.add(slot)
    return { ...row, colour: `var(--chart-${slot + 1})` }
  })
}
export const share = (part, total) => { const p = part / total * 100; return p > 0 && p < 1 ? 'under 1%' : `${Math.round(p)}%` }

// How the month splits up. The list beside it uses the same colours and names every part.
export function CategoryDonut({ slices }) {
  const { money } = useMoney()
  const [picked, setPicked] = useState(null)
  const total = slices.reduce((n, s) => n + s.currentPaise, 0)
  const rest = slices.slice(SLOTS)
  const parts = [...slices.slice(0, SLOTS), ...(rest.length ? [{ categoryId: 'rest', name: rest.length === 1 ? rest[0].name : `${rest.length} others`, colour: OTHER, currentPaise: rest.reduce((n, s) => n + s.currentPaise, 0) }] : [])]
  const shown = parts.find(p => p.categoryId === picked)
  const gap = parts.length > 1 ? 0.8 : 0
  let start = 0
  return (
    <div className="relative mx-auto my-5 size-44 shrink-0">
      <svg viewBox="0 0 100 100" className="chart-donut size-full -rotate-90" role="img" aria-label={`Spending by category. ${parts.map(p => `${p.name} ${money(p.currentPaise)}, ${share(p.currentPaise, total)}`).join('. ')}.`}>
        {parts.map(p => {
          const length = p.currentPaise / total * 100
          const from = start
          start += length
          return <circle key={p.categoryId} cx="50" cy="50" r="41" fill="none" pathLength="100" stroke={p.colour} strokeWidth={picked === p.categoryId ? 16 : 13} strokeDasharray={`${Math.max(0.4, length - gap)} 100`} strokeDashoffset={-from}
            className="cursor-pointer transition-[stroke-width,opacity] duration-200" opacity={shown && picked !== p.categoryId ? 0.35 : 1} pointerEvents="stroke"
            onPointerEnter={e => e.pointerType === 'mouse' && setPicked(p.categoryId)} onPointerLeave={e => e.pointerType === 'mouse' && setPicked(null)}
            onClick={e => e.nativeEvent.pointerType !== 'mouse' && setPicked(picked === p.categoryId ? null : p.categoryId)} />
        })}
      </svg>
      <div key={shown?.categoryId ?? 'all'} className="reveal pointer-events-none absolute inset-0 m-auto flex h-fit w-[108px] flex-col items-center text-center" aria-hidden="true">
        <span className="w-full truncate text-sm text-muted">{shown ? shown.name : 'Spent'}</span>
        <span className="text-lg leading-tight font-bold tracking-tight">{money(shown ? shown.currentPaise : total)}</span>
        {shown && <span className="text-sm text-muted">{share(shown.currentPaise, total)}</span>}
      </div>
    </div>
  )
}
