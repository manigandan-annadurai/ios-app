import { Capacitor, registerPlugin } from '@capacitor/core'
import { isAndroid } from './phone.js'

// The browser preview keeps the same settings in the page, with a stand-in for Face ID.
// It has no scanner either, so it takes the text of a code from the address: /?code=upi://pay?pa=shop@bank
const previewCode = Capacitor.isNativePlatform() ? null : new URLSearchParams(location.search).get('code')
const web = () => {
  const read = () => JSON.parse(localStorage.getItem('device') ?? '{}')
  const write = change => localStorage.setItem('device', JSON.stringify({ ...read(), ...change }))
  return {
    getState: async () => ({ lockOn: false, lockMethod: isAndroid ? 'fingerprint or face' : 'Face ID', preferences: '{}', ...read() }),
    setPreferences: async ({ value }) => write({ preferences: value }),
    setLock: async ({ on }) => { write({ lockOn: on }); return { lockOn: on } },
    updateWidget: async figures => write({ widget: figures }),
    scan: async () => { if (previewCode) return { text: previewCode }; throw new Error('The scanner works in the phone app.') },
    pay: async ({ query, copy, payment }) => write({ opened: copy ? 'gpay://' : `gpay://upi/pay?${query}`, copied: copy, payment }),
    clearPayment: async () => write({ payment: undefined }),
    ready: async () => {},
    unlocked: async () => window.previewLock, // a promise set by the tests
    reset: async () => localStorage.removeItem('device')
  }
}
export const Ledgerly = registerPlugin('Ledgerly', { web })
