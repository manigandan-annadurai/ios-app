import { App as Device } from '@capacitor/app'
import { createContext, useContext, useEffect, useState } from 'react'
import { Button } from '@app/components/Button.jsx'
import { ErrorText } from '@app/components/Field.jsx'
import { Sheet } from '@app/components/Sheet.jsx'
import { useToast } from '@app/components/Toast.jsx'
import { api } from '@app/lib/api.js'
import { useSave } from '@app/lib/form.js'
import { markSaved } from '@app/lib/motion.js'
import { useAccounts, useNames } from '@app/lib/queries.js'
import { useMoney } from '@app/lib/session.jsx'
import { Ledgerly } from '../device/bridge.js'
import { InsideSteps } from './InsideSteps.jsx'
import { forgetPayment, usePayment } from './kept.js'
import { findOption, PaidFrom, payingAccounts, payOptions } from './PaidFrom.jsx'
import { PaySheet } from './PaySheet.jsx'
import { startPayment } from './start.js'
import { TransferSheet } from './TransferSheet.jsx'
import { readUpiCode } from './upi.js'

const PayContext = createContext({})
export const usePay = () => useContext(PayContext)

// Google Pay on iPhone never says how a payment ended, so the person does. Closing this keeps the question for later.
function Outcome({ payment, onLater }) {
  const { money } = useMoney()
  const toast = useToast()
  const names = useNames()
  const { key } = payment
  const transfer = payment.entry.type === 'transfer'
  // Another bank may have been chosen in Google Pay, so the account can be corrected before anything is saved.
  const [from, setFrom] = useState(null)
  const [changing, setChanging] = useState(false)
  const [inside, setInside] = useState(false)
  const entry = { ...payment.entry, ...from }
  const accounts = useAccounts().data
  const options = transfer || !accounts ? [] : payOptions(payingAccounts(accounts))
  const paid = useSave({
    save: async () => { const saved = await api.post('/transactions', entry, key); await forgetPayment(); return saved },
    onDone: t => { markSaved(t.id); toast(`${transfer ? 'Transfer' : 'Expense'} of ${money(t.amountPaise)} saved`) }
  })
  const unpaid = useSave({ save: () => forgetPayment(), onDone: () => toast('Nothing was saved') })
  // The same payment once more, this time made in Google Pay itself.
  const again = useSave({ save: () => startPayment({ inside: true, upiId: payment.upiId, key, entry }), onDone: () => setInside(false) })
  const busy = paid.isPending || unpaid.isPending
  const bank = names.account(entry.accountId)?.name ?? 'your bank'
  const receiver = transfer ? names.account(entry.toAccountId)?.name ?? 'your bank' : entry.merchant
  if (inside) return (
    <Sheet modal={1} title="Pay inside Google Pay" onClose={onLater}>
      <ErrorText>{again.error?.message}</ErrorText>
      <InsideSteps transfer={transfer} upiId={payment.upiId} amountPaise={entry.amountPaise} to={receiver} from={bank} />
      {/* Not a footer: Ionic moves the footer of a short sheet out of it, and React then cannot take it away. */}
      <div className="mt-6 flex gap-3"><Button look="secondary" disabled={again.isPending} onClick={() => setInside(false)}>Back</Button><Button className="flex-1" pending={again.isPending} onClick={() => again.mutate()}>Copy and open</Button></div>
    </Sheet>
  )
  return (
    <Sheet modal={changing ? 1 : (options.length > 1 ? 0.6 : 0.5) + (payment.upiId ? 0.1 : 0)} title="Did it go through?" onClose={onLater}>
      <p className="text-lg font-bold">{money(entry.amountPaise)} {transfer && `from ${bank} `}to {receiver}</p>
      {!transfer && <p className="mt-1 break-all text-muted">From {[names.account(entry.accountId)?.name ?? 'your account', entry.upiId].filter(Boolean).join(', ')}</p>}
      {options.length > 1 && (changing
        ? <div className="mt-4"><PaidFrom options={options} value={findOption(options, entry)?.value} onChange={v => { const { accountId, upiId } = options.find(o => o.value === v); setFrom({ accountId, upiId }) }} /></div>
        : <div className="mt-4 flex items-center justify-between gap-3 rounded-card bg-sunken pl-3.5"><span>Paid from another bank?</span><button type="button" className="min-h-11 px-3.5 font-semibold text-brand" onClick={() => setChanging(true)}>Change</button></div>)}
      {payment.upiId && <div className="mt-2.5 flex items-center justify-between gap-3 rounded-card bg-sunken pl-3.5"><span>Refused by Google Pay?</span><button type="button" disabled={busy} className="min-h-11 px-3.5 font-semibold text-brand" onClick={() => setInside(true)}>Pay inside it</button></div>}
      <p className="mt-3 text-muted">Check in Google Pay first. If it is still processing, close this and answer later.</p>
      <ErrorText>{(paid.error ?? unpaid.error)?.message}</ErrorText>
      <div className="mt-5 grid gap-2.5">
        <Button onClick={() => paid.mutate()} pending={paid.isPending} disabled={busy}>Yes, save the {transfer ? 'transfer' : 'expense'}</Button>
        <Button look="secondary" onClick={() => unpaid.mutate()} pending={unpaid.isPending} disabled={busy}>No, it was not paid</Button>
      </div>
    </Sheet>
  )
}
export function PayProvider({ children }) {
  const payment = usePayment()
  const [step, setStep] = useState(null)
  const [later, setLater] = useState(false)
  useEffect(() => {
    const back = Device.addListener('appStateChange', ({ isActive }) => { if (isActive) setLater(false) })
    return () => { back.then(l => l.remove()) }
  }, [])
  const scan = async () => {
    setLater(false)
    if (payment) return // answer for the last payment before starting another
    try {
      const { text } = await Ledgerly.scan()
      setStep(text ? readUpiCode(text) : null)
    } catch (err) { setStep({ problem: err.message }) }
  }
  // to: the bank that receives the money, when the person has already chosen it
  const transfer = to => { setLater(false); if (!payment) setStep({ transfer: true, to }) }
  const close = () => setStep(null)
  return (
    <PayContext value={{ scan, transfer }}>
      {children}
      {step?.problem && (
        <Sheet modal title="Scan & Pay" onClose={close}>
          <p role="alert">{step.problem}</p>
          <div className="mt-6 flex gap-3"><Button look="secondary" className="flex-1" onClick={close}>Close</Button><Button className="flex-1" onClick={() => { close(); scan() }}>Scan again</Button></div>
        </Sheet>
      )}
      {step?.transfer && <TransferSheet to={step.to} onClose={close} />}
      {step?.payee && <PaySheet payee={step.payee} onClose={close} />}
      {payment && !later && !step && <Outcome key={payment.key} payment={payment} onLater={() => setLater(true)} />}
    </PayContext>
  )
}
