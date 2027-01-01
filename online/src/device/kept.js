// Takes the place of mobile/src/pay/kept.js. The payment that waits for an answer is kept in the safe storage of the phone,
// with the person it belongs to, so nobody else who signs in here is asked about it.
import { useQuery } from '@tanstack/react-query'
import { Ledgerly } from '@mobile/device/bridge.js'
import { keptPerson, native, PAYMENT, vault } from './native.js'

async function load() {
  if (!native) return null
  try {
    const { owner, payment } = JSON.parse(await vault.getItem(PAYMENT)) ?? {}
    return owner && owner === await keptPerson() ? payment : null
  } catch { return null }
}
export const isPaying = async () => Boolean(await load())
export const usePayment = () => useQuery({ queryKey: ['payment'], queryFn: load }).data
export const forgetPayment = () => vault.removeItem(PAYMENT)
/** Keeps the payment first and then opens Google Pay, because the phone may close this app meanwhile. */
export async function openGooglePay({ query, copy, payment }) {
  const owner = await keptPerson()
  if (!owner) throw new Error('You are signed out. Sign in again.')
  await vault.setItem(PAYMENT, JSON.stringify({ owner, payment }))
  try { await Ledgerly.pay({ query, copy }) } catch (err) { await forgetPayment(); throw err }
}
