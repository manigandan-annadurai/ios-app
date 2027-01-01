import { Capacitor } from '@capacitor/core'
import { Ledgerly } from '@mobile/device/bridge.js'

export const native = Capacitor.isNativePlatform()
export const SIGN_IN = 'sign-in'
export const PAYMENT = 'payment'
// The iPhone Keychain or Android Keystore, in the shape that Supabase asks for.
export const vault = {
  getItem: async key => (await Ledgerly.getSecret({ key })).value ?? null,
  setItem: (key, value) => Ledgerly.setSecret({ key, value }),
  removeItem: key => Ledgerly.removeSecret({ key })
}
/** Who is signed in on this phone, without asking the server. A browser keeps nobody. */
export const keptPerson = async () => {
  if (!native) return null
  try { return JSON.parse(await vault.getItem(SIGN_IN))?.user?.id ?? null } catch { return null }
}
// Only a debug build on a simulated phone can ask for this.
export const startCheck = () => native && Ledgerly.checkAsked().then(({ part }) => part && import('./check.js').then(m => m.check(part))).catch(() => {})
