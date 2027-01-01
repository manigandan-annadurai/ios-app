import { QuickAction as ScanAndPay } from '@mobile/overrides/features/overview/QuickAction.jsx'
import { native } from '../../../device/native.js'

// Only the phone apps have the scanner.
export const QuickAction = () => native && <ScanAndPay />
