import { ScanLine } from 'lucide-react'
import { PageAction } from '@app/components/Page.jsx'
import { usePay } from '../../../pay/PayProvider.jsx'

export function QuickAction() {
  const { scan } = usePay()
  return <PageAction icon={ScanLine} onClick={scan}>Scan & Pay</PageAction>
}
