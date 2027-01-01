// Tries the real server and the phone's safe storage with a made-up person. Only the GitHub build starts it, on a simulated phone,
// once for each part, with a restart of the app in between: first, second, last.
import { api } from '@app/lib/api.js'
import { Ledgerly } from '@mobile/device/bridge.js'
import { deleteAccount, register } from '../auth/actions.js'
import { supabase } from '../auth/supabase.js'
import { SIGN_IN, vault } from './native.js'

const random = () => crypto.randomUUID().replaceAll('-', '')
const available = async () => (await api.get('/overview')).position.availablePaise
const PARTS = {
  async first() {
    const person = { name: 'Check', email: `check-${random()}@example.com`, password: random() }
    await vault.setItem('check', JSON.stringify(person))
    await register(person)
    await api.get('/auth/session') // as for a real person, whose setup page only opens after this; the server of a far away phone is slow
    await api.post('/onboarding', { paydayDay: 28, accounts: [{ name: 'Test bank', type: 'savings', openingPaise: 5000000 }], commitments: [] })
    return available()
  },
  // Nobody signs in here, so the sign-in has to come from the safe storage.
  async second() {
    if (!(await supabase.auth.getSession()).data.session) throw new Error('Not signed in after a restart')
    return available()
  },
  async last() {
    await deleteAccount(JSON.parse(await vault.getItem('check')))
    await vault.removeItem('check')
    if (await vault.getItem(SIGN_IN)) throw new Error('The sign-in was left on the phone')
    return 'deleted'
  }
}
export async function check(part) {
  const text = await PARTS[part]().then(result => `ok ${part} ${result}`, err => `failed ${part}: ${err?.message} ${err?.code ?? ''}`)
  await Ledgerly.checkAnswer({ text })
}
