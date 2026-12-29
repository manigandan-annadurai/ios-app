import { CloudOff, RotateCcw } from 'lucide-react'
import { Button } from './Button.jsx'

const TONES = { neutral: 'bg-sunken text-muted', good: 'bg-in-soft text-in', warn: 'bg-warn-soft text-warn', bad: 'bg-danger-soft text-danger' }
export const Badge = ({ tone = 'neutral', icon: Icon, children }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap ${TONES[tone]}`}>{Icon && <Icon className="size-3.5" aria-hidden="true" />}{children}</span>
)
export function Progress({ value, max, label, tone = 'good', mark, colour }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, value / max * 100)) : 0
  const fill = { good: 'bg-brand', warn: 'bg-warn', bad: 'bg-danger' }[tone]
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="relative h-2 overflow-hidden rounded-full bg-sunken">
      <div className={`grow h-full rounded-full transition-[width] duration-500 ${fill}`} style={{ width: `${percent}%`, background: colour }} />
      {mark && <span className="absolute inset-y-0 w-0.5 bg-surface" style={{ left: `${mark}%` }} />}
    </div>
  )
}
export const Skeleton = ({ className = 'h-5' }) => <div className={`animate-pulse rounded-card bg-sunken ${className}`} />
export const LoadingRows = ({ rows = 5 }) => (
  <div role="status" aria-label="Loading" className="space-y-4 py-2">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
)
export const Empty = ({ icon: Icon, title, children, action }) => (
  <div className="flex flex-col items-start gap-3 py-8">
    {Icon && <Icon className="size-7 text-brand" strokeWidth={1.6} aria-hidden="true" />}
    <div><h3 className="font-bold">{title}</h3><p className="mt-1 max-w-[52ch] text-muted">{children}</p></div>{action}
  </div>
)
export const LoadError = ({ error, retry }) => (
  <div role="alert" className="flex flex-col items-start gap-3 py-8">
    <CloudOff className="size-7 text-danger" strokeWidth={1.6} aria-hidden="true" />
    <div><h3 className="font-bold">This did not load</h3><p className="mt-1 text-muted">{error?.message}</p></div>
    <Button look="secondary" icon={RotateCcw} onClick={() => retry()}>Try again</Button>
  </div>
)
// Keeps showing earlier data if a background refresh fails.
export function Loaded({ query, skeleton, children }) {
  if (query.data !== undefined) return children(query.data)
  if (query.isError) return <LoadError error={query.error} retry={query.refetch} />
  return skeleton ?? <LoadingRows />
}
