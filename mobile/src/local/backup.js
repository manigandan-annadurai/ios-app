// A backup is one readable JSON file with every record on the phone. Restoring replaces everything or changes nothing.
import { AppError } from '@server/http/errors.js'
import { LISTS } from './database.js'
import { isReceipt, today } from './ledger.js'
import { MIGRATIONS } from './schema.js'

const APP = 'mg-wallet'
const FORMAT = 1
// Parents come before the records that point at them.
const TABLES = ['profile', 'accounts', 'statements', 'categories', 'commitments', 'occurrences', 'transactions', 'budgets', 'goals', 'goal_entries', 'receipts']
const ADDED = { receipts: 4 } // tables that older backups do not have, with the database version that brought them
const LEFT_OUT = ['idempotencyKey', 'requestHash'] // only guard against a double tap on this phone
const bad = message => new AppError(422, 'bad_backup', message)
const DAMAGED = 'This backup is damaged or incomplete, so nothing was changed. Try another copy of the file.'
const columnsOf = async (db, table) => (await db.raw(`PRAGMA table_info(${table})`)).filter(c => !LEFT_OUT.includes(c.name))

// Photos are large, so they are read and written one at a time.
async function receipts(db) {
  const rows = []
  for (const { transactionId } of await db.raw('SELECT transactionId FROM receipts ORDER BY transactionId')) rows.push(...await db.raw('SELECT * FROM receipts WHERE transactionId = ?', transactionId))
  return rows
}
export async function createBackup(db) {
  const data = {}
  for (const table of TABLES) {
    const names = (await columnsOf(db, table)).map(c => c.name)
    const rows = table === 'receipts' ? await receipts(db) : await db.raw(`SELECT ${names.join(', ')} FROM ${table}`)
    data[table] = rows.map(row => Object.fromEntries(names.map(n => [n, row[n] ?? null])))
  }
  const counts = Object.fromEntries(TABLES.map(t => [t, data[t].length]))
  return { name: `MG-Wallet-backup-${await today(db)}.json`, text: JSON.stringify({ app: APP, format: FORMAT, schema: MIGRATIONS.length, savedAt: new Date().toISOString(), counts, data }) }
}

// Looks at the file only. What it holds is checked again, record by record, when it is restored.
export function readBackup(text) {
  let backup
  try { backup = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw bad(text.includes(`"${APP}"`) ? DAMAGED : 'This is not an MG Wallet backup. Choose a file named MG-Wallet-backup, ending in .json.') }
  if (backup?.app !== APP) throw bad('This is not an MG Wallet backup. Choose a file named MG-Wallet-backup, ending in .json.')
  if (!Number.isInteger(backup.format) || !Number.isInteger(backup.schema)) throw bad(DAMAGED)
  if (backup.format > FORMAT || backup.schema > MIGRATIONS.length) throw bad('This backup was made by a newer version of MG Wallet. Update the app, then restore it.')
  for (const [table, version] of Object.entries(ADDED)) if (backup.schema < version && backup.data) { backup.data[table] = []; backup.counts = { ...backup.counts, [table]: 0 } }
  const whole = TABLES.every(t => Array.isArray(backup.data?.[t]) && backup.data[t].length === backup.counts?.[t]) && backup.data.profile.length === 1
  if (!whole || Number.isNaN(Date.parse(backup.savedAt))) throw bad(DAMAGED)
  return backup
}

// SQLite accepts text in a number column, so types are checked here.
const fits = (value, column) => value === null || value === undefined ? !column.notnull : column.type === 'INTEGER' ? Number.isSafeInteger(value) : typeof value === 'string'
const isList = text => { try { return Array.isArray(JSON.parse(text)) } catch { return false } }

// Runs inside one transaction. Any problem throws, which puts back everything that was there.
export async function restoreBackup(db, backup) {
  await db.script('PRAGMA defer_foreign_keys = ON;')
  for (const table of [...TABLES].reverse()) await db.run(`DELETE FROM ${table}`)
  for (const table of TABLES) {
    const known = new Map((await columnsOf(db, table)).map(c => [c.name, c]))
    const rows = backup.data[table]
    if (!rows.length) continue
    const names = Object.keys(rows[0] ?? {})
    const sound = rows.every(r => r && Object.keys(r).length === names.length && names.every(n => known.has(n) && n in r && fits(r[n], known.get(n))) && LISTS.every(n => !(n in r) || isList(r[n])) && (table !== 'receipts' || isReceipt(r.image)))
    // A column added since the backup was made takes its default.
    if (!sound || (backup.schema === MIGRATIONS.length && names.length !== known.size)) throw bad(DAMAGED)
    const size = table === 'receipts' ? 1 : Math.max(1, Math.floor(900 / names.length)) // SQLite limits how many values one statement takes
    for (let i = 0; i < rows.length; i += size) {
      const part = rows.slice(i, i + size)
      try { await db.run(`INSERT INTO ${table} (${names.join(', ')}) VALUES ${part.map(() => `(${names.map(() => '?').join(', ')})`).join(', ')}`, ...part.flatMap(r => names.map(n => r[n] ?? null))) } catch (err) {
        if (/constraint|mismatch/i.test(err?.message)) throw bad(DAMAGED)
        throw err
      }
    }
  }
  if ((await db.raw('PRAGMA foreign_key_check')).length) throw bad(DAMAGED)
}
