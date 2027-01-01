// Tries the real server and the phone's safe storage with a made-up person. Only the GitHub build starts it, on a simulated phone,
// once for each part, with a restart of the app in between: first, second, last.
import { api } from '@app/lib/api.js'
import { Ledgerly } from '@mobile/device/bridge.js'
import { deleteAccount, register } from '../auth/actions.js'
import { supabase } from '../auth/supabase.js'
import { SIGN_IN, vault } from './native.js'

const random = () => crypto.randomUUID().replaceAll('-', '')
const available = async () => (await api.get('/overview')).position.availablePaise
// A receipt photo goes to the private storage and comes back the same. One is left, to go with the account.
async function photos() {
  const [[{ id: accountId }], categories] = [await api.get('/accounts'), await api.get('/categories')]
  const spend = () => api.post('/transactions', { type: 'expense', amountPaise: 100, accountId, categoryId: categories.find(c => c.kind === 'expense').id, date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) })
  const image = Object.assign(document.createElement('canvas'), { width: 40, height: 60 }).toDataURL('image/jpeg')
  const [kept, gone] = [await spend(), await spend()]
  for (const { id } of [kept, gone]) await api.put(`/transactions/${id}/receipt`, { image })
  if ((await api.get(`/transactions/${kept.id}/receipt`))?.image !== image) throw new Error('The photo did not come back')
  if (!(await api.get('/transactions')).items.every(t => t.hasReceipt)) throw new Error('The photo is not marked in the list')
  await api.delete(`/transactions/${gone.id}`)
  if (await api.get(`/transactions/${gone.id}/receipt`)) throw new Error('The photo outlived its transaction')
}
const PARTS = {
  async first() {
    const person = { name: 'Check', email: `check-${random()}@example.com`, password: random() }
    await vault.setItem('check', JSON.stringify(person))
    await register(person)
    await api.get('/auth/session') // as for a real person, whose setup page only opens after this; the server of a far away phone is slow
    await api.post('/onboarding', { paydayDay: 28, accounts: [{ name: 'Test bank', type: 'savings', openingPaise: 5000100 }], commitments: [] })
    await photos()
    return available()
  },
  // Nobody signs in here, so the sign-in has to come from the safe storage.
  async second() {
    if (!(await supabase.auth.getSession()).data.session) throw new Error('Not signed in after a restart')
    await Ledgerly.setPreferences({ value: '{"weekly":true}' }) // planned at the next start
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
