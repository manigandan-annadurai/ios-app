import { brand } from '../config/brand.js'

// A ledger page: a spine, a base rule and two entries.
export function BrandMark({ inverse, compact }) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={inverse ? '#C5F4D8' : '#10483D'} />
        <path d="M10 8v16h12M15 11h7M15 16h7" fill="none" stroke={inverse ? '#10483D' : '#C5F4D8'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={compact ? 'sr-only' : 'text-[17px] font-bold tracking-tight'}>{brand.name}</span>
    </span>
  )
}
