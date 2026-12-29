import { registerPlugin } from '@capacitor/core'

// The browser preview keeps the same settings in the page, with a stand-in for Face ID.
const web = () => {
  const read = () => JSON.parse(localStorage.getItem('device') ?? '{}')
  const write = change => localStorage.setItem('device', JSON.stringify({ ...read(), ...change }))
  return {
    getState: async () => ({ lockOn: false, lockMethod: 'Face ID', preferences: '{}', ...read() }),
    setPreferences: async ({ value }) => write({ preferences: value }),
    setLock: async ({ on }) => { write({ lockOn: on }); return { lockOn: on } },
    updateWidget: async figures => write({ widget: figures }),
    ready: async () => {},
    reset: async () => localStorage.removeItem('device')
  }
}
export const Ledgerly = registerPlugin('Ledgerly', { web })
