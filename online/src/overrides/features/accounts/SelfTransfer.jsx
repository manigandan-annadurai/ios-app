import { AddMoney as AddWithGooglePay, SelfTransfer as TransferWithGooglePay } from '@mobile/overrides/features/accounts/SelfTransfer.jsx'
import { native } from '../../../device/native.js'

// A browser cannot open Google Pay.
export const SelfTransfer = ({ accounts }) => native && <TransferWithGooglePay accounts={accounts} />
export const AddMoney = ({ account }) => native && <AddWithGooglePay account={account} />
