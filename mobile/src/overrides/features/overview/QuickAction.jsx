import { ScanLine } from 'lucide-react'
import { Button } from '@app/components/Button.jsx'
import { useScanToPay } from '../../../pay/PayProvider.jsx'

export function QuickAction() {
  const scan = useScanToPay()
  return <Button look="secondary" icon={ScanLine} onClick={scan}>Scan & Pay</Button>
}
