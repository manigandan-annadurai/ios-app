import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { Button, IconButton } from './Button.jsx'

// A native modal dialog: it traps focus, closes on Escape and returns focus to whatever opened it.
export function Sheet({ title, onClose, onSubmit, footer, children, dirty, modal, initialFocus }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    const { style } = document.body
    const before = [style.overflow, style.paddingRight]
    const scrollbar = innerWidth - document.documentElement.clientWidth
    dialog.showModal()
    if (style.overflow !== 'hidden') { style.overflow = 'hidden'; style.paddingRight = `${scrollbar}px` } // no sideways jump
    dialog.querySelector(initialFocus ?? '[data-autofocus]')?.focus()
    return () => { [style.overflow, style.paddingRight] = before; dialog.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const Body = onSubmit ? 'form' : 'div'
  return (
    <dialog ref={ref} aria-labelledby={id} className={`sheet ${modal ? 'modal' : ''}`}
      onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose() }}
      onMouseDown={e => { if (e.target === e.currentTarget && !dirty) onClose() }}>
      <Body className={onSubmit ? '' : 'sheet-body'} {...(onSubmit && {
        noValidate: true, onSubmit, onKeyDown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.requestSubmit() } }
      })}>
        <header className="flex items-center justify-between gap-4 border-b py-2.5 pr-3 pl-5">
          <h2 id={id} className="text-lg font-bold tracking-tight">{title}</h2>
          <IconButton label="Close" icon={X} onClick={onClose} />
        </header>
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
        {footer && <footer className="flex items-center gap-3 border-t px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</footer>}
      </Body>
    </dialog>
  )
}
export function ConfirmDialog({ title, children, action = 'Delete', onConfirm, onClose, pending, error }) {
  return (
    <Sheet modal title={title} onClose={onClose} footer={<>
      <Button look="secondary" className="flex-1" onClick={onClose} data-autofocus>Cancel</Button>
      <Button look="dangerSolid" className="flex-1" onClick={onConfirm} pending={pending}>{action}</Button>
    </>}>
      <div className="text-muted">{children}</div>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error.message}</p>}
    </Sheet>
  )
}
