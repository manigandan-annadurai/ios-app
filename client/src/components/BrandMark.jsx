import { brand, mark } from '../config/brand.js'

export function BrandMark({ inverse, compact }) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={inverse ? '#C5F4D8' : '#10483D'} />
        <path d={mark} transform="translate(5.8 10.6) scale(0.3)" fill="none" stroke={inverse ? '#10483D' : '#C5F4D8'} strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={compact ? 'sr-only' : 'text-[17px] font-bold tracking-tight'}>{brand.name}</span>
    </span>
  )
}
