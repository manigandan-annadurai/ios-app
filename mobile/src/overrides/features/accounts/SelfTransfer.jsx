import { ArrowLeftRight } from 'lucide-react'
import { Button } from '@app/components/Button.jsx'
import { usePay } from '../../../pay/PayProvider.jsx'

export function SelfTransfer({ accounts }) {
  const { transfer } = usePay()
  if (accounts.filter(a => a.type === 'savings').length < 2) return null
  return <Button look="secondary" icon={ArrowLeftRight} className="mt-2 w-full" onClick={transfer}>Transfer with Google Pay</Button>
}
