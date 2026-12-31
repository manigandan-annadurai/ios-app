import { brand } from '../config/brand.js'

export function BrandMark({ compact }) {
  return (
    <span className="inline-flex items-center gap-3">
      <img src="/logo.webp" alt="" className="size-10 shrink-0" />
      <span className={compact ? 'sr-only' : 'text-[17px] font-bold tracking-tight'}>{brand.name}</span>
    </span>
  )
}
