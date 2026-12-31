import { AppError } from '@server/http/errors.js'
import { DEFAULT_CATEGORIES, categoryKey } from '@domain/categories.js'
import { MIGRATIONS } from './schema.js'

const BOOLEANS = ['archived', 'adjusted', 'skipped', 'hideAmounts', 'largeAmounts', 'hasReceipt']
export const LISTS = ['shares', 'otherUpiIds']
const INTERNAL = ['idempotencyKey', 'nameKey']
const clean = row => {
  for (const key of BOOLEANS) if (key in row) row[key] = Boolean(row[key])
  for (const key of INTERNAL) delete row[key]
  for (const key of LISTS) if (typeof row[key] === 'string') row[key] = JSON.parse(row[key])
  return row
}
const bind = values => values.map(v => v === undefined ? null : Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v)

// 24 hex characters, starting with the time, so ids sort by creation and match the shared validation.
let counter = 0
export function newId() {
  counter = (counter + 1) % 0x10000
  const random = crypto.getRandomValues(new Uint8Array(4))
  return Date.now().toString(16).padStart(12, '0') + counter.toString(16).padStart(4, '0') + [...random].map(b => b.toString(16).padStart(2, '0')).join('')
}

// What the ledger code reads and writes with. driver: { run(sql, values), all(sql, values), script(sql) }
export function connect(driver) {
  const db = {
    all: async (sql, ...values) => (await driver.all(sql, bind(values))).map(clean),
    get: async (sql, ...values) => (await db.all(sql, ...values))[0] ?? null,
    value: async (sql, ...values) => Object.values((await driver.all(sql, bind(values)))[0] ?? { none: null })[0],
    raw: (sql, ...values) => driver.all(sql, bind(values)), // as stored, for a backup
    script: sql => driver.script(sql),
    run: (sql, ...values) => driver.run(sql, bind(values)),
    async insert(table, row) {
      const record = { id: newId(), ...row }
      const keys = Object.keys(record)
      await db.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...Object.values(record))
      return db.get(`SELECT * FROM ${table} WHERE id = ?`, record.id)
    },
    async update(table, id, changes) {
      const keys = Object.keys(changes)
      if (keys.length) await db.run(`UPDATE ${table} SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, ...Object.values(changes), id)
      return db.get(`SELECT * FROM ${table} WHERE id = ?`, id)
    }
  }
  return db
}
// driver: also begin(), commit(), rollback(), erase() and maybe saved()
export async function openDatabase(driver) {
  const db = connect(driver)
  async function transact(work) {
    await driver.begin()
    let result
    try {
      result = await work(db)
      await driver.commit()
    } catch (err) {
      await driver.rollback().catch(() => {})
      throw err
    }
    await driver.saved?.()
    return result
  }
  async function prepare() {
    const version = await db.value('PRAGMA user_version') ?? 0
    if (version > MIGRATIONS.length) throw new AppError(500, 'newer_data', 'This data was saved by a newer version of the app. Update the app to open it.')
    // Rebuilding a table needs the reference checks off, so they run once at the end of each step instead.
    if (version < MIGRATIONS.length) await driver.script('PRAGMA foreign_keys = OFF;')
    for (let v = version; v < MIGRATIONS.length; v++) {
      await transact(async () => {
        for (const statement of MIGRATIONS[v].split(';\n').map(s => s.trim()).filter(Boolean)) await driver.script(`${statement.replace(/;$/, '')};`)
        if ((await db.all('PRAGMA foreign_key_check')).length) throw new Error('The update would break links between records.')
        await driver.script(`PRAGMA user_version = ${v + 1};`)
      })
    }
    await driver.script('PRAGMA foreign_keys = ON;')
    if (!await db.get('SELECT id FROM profile')) {
      await transact(async () => {
        await db.run('INSERT INTO profile (id, name, timezone, currency) VALUES (1, ?, ?, ?)', 'Me', 'Asia/Kolkata', 'INR')
        for (const [kind, rows] of Object.entries(DEFAULT_CATEGORIES)) for (const [name, icon] of rows) await db.insert('categories', { kind, name, nameKey: categoryKey(name), icon })
      })
    }
  }
  await prepare()

  // One connection is shared, so every request waits its turn. Each one is a single all-or-nothing transaction.
  let queue = Promise.resolve()
  const enqueue = work => { const next = queue.then(work); queue = next.catch(() => {}); return next }
  return {
    transaction: work => enqueue(() => transact(work)),
    erase: () => enqueue(async () => { await driver.erase(); await prepare() })
  }
}
