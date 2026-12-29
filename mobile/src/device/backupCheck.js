// Run only by the GitHub build, on a simulated iPhone with made-up records: launch with -checkBackup YES.
// Backs up and restores through the iPhone's own SQLite, then leaves the records as they were.
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { api, makeBackup, openBackup, restore } from '@app/lib/api.js'

const same = (a, b, what) => { if (JSON.stringify(a.data) !== JSON.stringify(b.data)) throw new Error(what) }
const take = async () => { const { name, text } = await makeBackup(); return openBackup(new File([text], name)) }
async function check() {
  const start = await take()
  // Enough rows to need more than one statement.
  for (let i = 0; i < 200; i++) await api.post('/goals', { name: `Goal ${i}`, targetPaise: 100 + i, targetDate: null, note: 'Café ☕ "quoted"' })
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
  return `ok, ${full.counts.goals} goals, ${start.counts.transactions} transactions, ${start.counts.categories} categories`
}
export async function runBackupCheck() {
  const data = await check().catch(err => `failed: ${err.message}`)
  console.log('Backup check', data)
  await Filesystem.writeFile({ path: 'backup-check.txt', data, directory: Directory.Cache, encoding: Encoding.UTF8 })
}
