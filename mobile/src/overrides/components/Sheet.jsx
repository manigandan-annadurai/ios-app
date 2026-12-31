import { IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react'
import { useEffect, useRef } from 'react'
import { Button } from '@app/components/Button.jsx'

// Same contract as the web sheet, shown as a native iOS card that can be swiped away unless there are unsaved changes.
// modal is a short card. It can also be a number, how much of the screen it takes, and that may change while it is open.
export function Sheet({ title, onClose, onSubmit, footer, children, dirty, modal, initialFocus }) {
  const ref = useRef(null)
  const height = typeof modal === 'number' ? modal : modal ? 0.4 : 1
  const steps = useRef([0, ...typeof modal === 'number' && modal < 1 ? [modal, 1] : [height]])
  const opened = useRef(false)
  useEffect(() => { if (opened.current) ref.current?.setCurrentBreakpoint(height) }, [height])
  const Body = onSubmit ? 'form' : 'div'
  return (
    <IonModal ref={ref} isOpen breakpoints={steps.current} initialBreakpoint={steps.current[1]} expandToScroll={!modal} aria-label={title} onDidDismiss={onClose}
      canDismiss={async (_data, role) => !dirty || !['gesture', 'backdrop'].includes(role)}
      onDidPresent={() => { opened.current = true; ref.current?.querySelector(initialFocus ?? '[data-autofocus]')?.focus({ preventScroll: true }) }}>
      <Body className="sheet-form" {...(onSubmit && { noValidate: true, onSubmit })}>
        <IonHeader><IonToolbar><IonTitle>{title}</IonTitle><IonButtons slot="start"><IonButton type="button" onClick={() => ref.current.dismiss(null, 'close')}>{dirty ? 'Cancel' : 'Close'}</IonButton></IonButtons></IonToolbar></IonHeader>
        <IonContent><div className="px-5 py-5">{children}</div></IonContent>
        {footer && <IonFooter><IonToolbar><div className="flex items-center gap-3 px-4 py-1.5">{footer}</div></IonToolbar></IonFooter>}
      </Body>
    </IonModal>
  )
}
export function ConfirmDialog({ title, children, action = 'Delete', onConfirm, onClose, pending, error }) {
  return (
    <Sheet modal title={title} onClose={onClose}>
      <div className="text-muted">{children}</div>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error.message}</p>}
      <div className="mt-6 flex gap-3"><Button look="secondary" className="flex-1" onClick={onClose} data-autofocus>Cancel</Button><Button look="dangerSolid" className="flex-1" onClick={onConfirm} pending={pending}>{action}</Button></div>
    </Sheet>
  )
}
