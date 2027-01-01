import { ArrowLeftRight, Plus } from 'lucide-react'
import { Button } from '@app/components/Button.jsx'
import { usePay } from '../../../pay/PayProvider.jsx'

export function SelfTransfer({ accounts }) {
  const { transfer } = usePay()
  if (accounts.filter(a => a.type === 'savings').length < 2) return null
  return <Button look="secondary" icon={ArrowLeftRight} className="mt-2 w-full" onClick={() => transfer()}>Transfer with Google Pay</Button>
}
// Google Pay can only send, so money is added by sending it from another bank of the same person.
export function AddMoney({ account }) {
  const { transfer } = usePay()
  return account.type === 'savings' && <Button look="secondary" size="sm" icon={Plus} className="mb-4 ml-9" aria-label={`Add money to ${account.name}`} onClick={() => transfer(account.id)}>Add money</Button>
}
