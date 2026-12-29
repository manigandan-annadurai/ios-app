import { brand, mark } from '../config/brand.js'

export function BrandMark({ inverse, compact }) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={inverse ? '#0A2B25' : '#10483D'} />
        <g transform="scale(0.03125)" fill="none">
          {mark.ring.map(([colour, d]) => <path key={colour} d={d} stroke={colour} strokeWidth="88" />)}
          <path d={mark.m} stroke="#F6F7F3" strokeWidth="80" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
      <span className={compact ? 'sr-only' : 'text-[17px] font-bold tracking-tight'}>{brand.name}</span>
    </span>
  )
}
