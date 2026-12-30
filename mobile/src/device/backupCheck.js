import { LocalNotifications } from '@capacitor/local-notifications'
// Run only by the GitHub build, on a simulated phone with made-up records: launch with -checkBackup YES, or --ez checkBackup true on Android.
// Backs up and restores through the phone's own SQLite, then leaves the records as they were.
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { api, makeBackup, openBackup, restore } from '@app/lib/api.js'

const same = (a, b, what) => { if (JSON.stringify(a.data) !== JSON.stringify(b.data)) throw new Error(what) }
const take = async () => { const { name, text } = await makeBackup(); return openBackup(new File([text], name)) }
async function check() {
  const start = await take()
  // Enough rows to need more than one statement.
  for (let i = 0; i < 200; i++) await api.post('/goals', { name: `Goal ${i}`, targetPaise: 100 + i, targetDate: null, note: 'Café ☕ "quoted"' })
  // Photos of a real size, on the transactions that are there.
  const { items } = await api.get('/transactions')
  for (const t of items.slice(0, 3)) await api.put(`/transactions/${t.id}/receipt`, { image: `data:image/jpeg;base64,${'/9j/4AAQ'.repeat(32_000)}` })
  const full = await take()
  await api.post('/goals', { name: 'Added later', targetPaise: 100, targetDate: null, note: '' })
  await restore(full)
  same(await take(), full, 'The restored records differ from the backup.')
  for (const spoil of [b => { b.data.goals.at(-1).targetPaise = -5 }, b => { b.data.budgets.push({ id: 'x', month: '2026-12', categoryId: 'missing', limitPaise: 100 }) }]) {
    const damaged = structuredClone(full)
    spoil(damaged)
    const code = await restore(damaged).then(() => 'none', err => err.code)
    if (code !== 'bad_backup') throw new Error(`A damaged backup gave ${code}.`)
    same(await take(), full, 'A damaged backup changed the records.')
  }
  await restore(start)
  same(await take(), start, 'The first records did not come back.')
  return `ok, ${full.counts.goals} goals, ${full.counts.receipts} photos, ${start.counts.transactions} transactions, ${start.counts.categories} categories`
}
// Only reported. A slow answer here must not hold anything else up.
async function notifications() {
  const start = Date.now()
  const answer = await Promise.race([LocalNotifications.checkPermissions().then(r => r.display, err => err.message), new Promise(r => setTimeout(r, 15_000, 'no answer'))])
  return `notifications: ${answer} after ${Date.now() - start} ms`
}
export async function runBackupCheck() {
  const data = `${await check().catch(err => `failed: ${err.message}`)}, ${await notifications()}`
  console.log('Backup check', data)
  await Filesystem.writeFile({ path: 'backup-check.txt', data, directory: Directory.Cache, encoding: Encoding.UTF8 })
}
