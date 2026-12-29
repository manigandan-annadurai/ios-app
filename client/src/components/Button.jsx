import { LoaderCircle } from 'lucide-react'

const LOOK = {
  primary: 'bg-brand text-on-brand hover:opacity-90',
  tone: 'bg-tone text-on-tone hover:opacity-90 duration-300',
  secondary: 'border border-line-strong/60 bg-surface text-ink hover:border-line-strong hover:bg-sunken/50',
  quiet: 'text-ink hover:bg-sunken',
  danger: 'border border-danger/50 text-danger hover:bg-danger-soft',
  dangerSolid: 'bg-danger text-canvas hover:opacity-90'
}
export function buttonClass({ look = 'primary', size = 'md', className = '' } = {}) {
  const shape = size === 'icon' ? 'size-11 justify-center' : size === 'sm' ? 'h-9 px-3 text-sm' : 'h-11 px-4 text-[15px]'
  return `inline-flex shrink-0 items-center justify-center gap-1.5 rounded-card font-semibold whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60 ${shape} ${LOOK[look]} ${className}`
}
export function Button({ look, size, className, pending, icon: Icon, children, disabled, type = 'button', ...rest }) {
  return (
    <button type={type} className={buttonClass({ look, size, className })} disabled={disabled || pending} aria-busy={pending || undefined} {...rest}>
      {pending ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden="true" /> : Icon && <Icon className="size-[18px]" aria-hidden="true" />}
      {children}
    </button>
  )
}
export const IconButton = ({ label, icon, look = 'quiet', ...rest }) => <Button look={look} size="icon" icon={icon} aria-label={label} title={label} {...rest} />
